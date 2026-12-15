/**
 * Makes a new, clean shop-style picture of a garment from an ordinary photo.
 * Steps: read the photo, describe the garment, ask the image model to redo it, then check the result against the original.
 */
import { create } from 'zustand'
import { db } from '@/db/db'
import { getBlob, updateGarment } from '@/db/repo'
import type { Garment } from '@/db/types'
import { deltaE, lightness } from '@/lib/color'
import { addGarmentImage, canvas, compose, dataURLtoBlob, decode, readColors, segment, toBlob, type Segmented } from '@/lib/image'
import { bbox, QUICK } from '@/lib/imaging'
import { Wardrobe } from '@/lib/wardrobe'
import { loadTables } from '@/state/data'
import { classifyGarment } from './classify'
import { AIError, run, type AIErrorCode } from './client'
import { imageResult, type Health } from './schemas'

/** Reference pictures: the whole garment plus close-ups, because the free model only looks at 512 px per picture. */
async function references(photo: Blob, s: Segmented | undefined, side: number, close: boolean): Promise<string[]> {
  const bm = await decode(photo); const k = s ? bm.width / s.img.width : 1, b = s && bbox(s.mask, s.img.width, s.img.height, 0.4)
  const m = b ? Math.max(b.w, b.h) * 0.08 : 0; const x0 = b ? Math.max(0, (b.x - m) * k) : 0, y0 = b ? Math.max(0, (b.y - m) * k) : 0, x1 = b ? Math.min(bm.width, (b.x + b.w + m) * k) : bm.width, y1 = b ? Math.min(bm.height, (b.y + b.h + m) * k) : bm.height
  const cut = (x: number, y: number, w: number, h: number) => { const z = Math.min(1, side / Math.max(w, h)), c = canvas(w * z, h * z), g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(bm, x, y, w, h, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.92) }
  const W = x1 - x0, H = y1 - y0, out = [cut(x0, y0, W, H)]; if (close && Math.max(W, H) > side * 1.3) out.push(...(H >= W ? [cut(x0, y0, W, H * 0.55), cut(x0, y0 + H * 0.45, W, H * 0.55)] : [cut(x0, y0, W * 0.55, H), cut(x0 + W * 0.45, y0, W * 0.55, H)])); bm.close(); return out
}
export interface RemakeOptions { quality?: 'best' | 'fast'; note?: string }
export async function remakeGarment(id: string, h: Health, o: RemakeOptions = {}): Promise<{ review: string[] }> {
  if (!h.capabilities.image) throw new AIError('unsupported')
  const w = new Wardrobe(await loadTables()), g = w.garment.get(id); if (!g) throw new AIError('server', 'missing')
  const src = w.imagesOf(id).find((i) => i.kind === 'original') ?? w.imagesOf(id).find((i) => i.source === 'camera'); const photo = await getBlob(src?.blobId); if (!src || !photo) throw new AIError('server', 'missing')
  const seg = await segment(photo).catch(() => undefined), before = seg && readColors(compose(seg, QUICK)).primary; const free = h.free.image
  const images = await references(photo, seg, free ? 508 : 1400, free)
  const r = await run(o.quality === 'fast' ? 'image_catalog' : 'image_premium', '/v1/image-edit', imageResult, { images, mode: o.quality === 'fast' ? 'catalog' : 'premium', quality: o.quality ?? 'best', background: before && lightness(before) > 78 ? 'grey' : 'white', seed: Math.floor(Math.random() * 1e6), instructions: o.note ?? '', garment: { type: w.sub(g)?.name, color: g.primaryColor, pattern: g.pattern, material: g.material, fit: g.fit, neckline: g.neckline, sleeve: g.sleeve, length: g.length, details: g.details } }, { h, images: 1, fresh: true, keep: false, targetId: id })
  const raw = await dataURLtoBlob(r.image), review = ['generated']; let out = raw
  try { const s = await segment(raw); if (!s.review.includes('almost_nothing')) { const c = compose(s, { ...QUICK, light: 0, align: false }); const after = readColors(c).primary; if (before && after && deltaE(before, after) > 17) review.push('color_changed'); out = await toBlob(c, 'image/webp', 0.93) } } catch { /* keep the picture with its plain background */ }
  await addGarmentImage(id, out, 'enhanced', { source: 'external', provider: h.provider.image ?? undefined, sourceImageId: src.id, params: { quality: o.quality ?? 'best', note: o.note }, review, prefer: true }); return { review }
}

// ---------- queue: survives closing the app, because the state lives in each garment
interface Q { now?: string; step?: 'look' | 'make'; stopped?: AIErrorCode }
export const useRemake = create<Q>(() => ({}))
let busy = false
export const tomorrowUTC = (n = Date.now()) => { const d = new Date(n); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) }
export async function queueRemake(ids: string[], h: Health | undefined, o: RemakeOptions = {}) { for (const id of ids) await updateGarment(id, { remake: 'pending', remakeNote: o.note, remakeQuality: o.quality ?? 'best' }); await startRemakes(h, true) }
export async function startRemakes(h: Health | undefined, force = false) {
  if (busy || !h?.capabilities.image) return; const wait = (await db.kv.get('remakeAfter'))?.value as number | undefined; if (wait && wait > Date.now() && !force) { useRemake.setState({ stopped: 'quota' }); return }
  busy = true; useRemake.setState({ stopped: undefined })
  try {
    for (;;) {
      const next = (await db.garments.filter((g) => g.remake === 'pending').toArray()).sort((a, b) => a.createdAt - b.createdAt)[0] as Garment | undefined; if (!next) break
      try {
        if (h.capabilities.classify && !next.details) { useRemake.setState({ now: next.id, step: 'look' }); try { const w = new Wardrobe(await loadTables()); await classifyGarment(w, w.garment.get(next.id)!, h) } catch (e) { if (e instanceof AIError && !['bad_response', 'server', 'unsupported'].includes(e.code)) throw e } } // without a description it still has the photo
        useRemake.setState({ now: next.id, step: 'make' }); await remakeGarment(next.id, h, { quality: next.remakeQuality, note: next.remakeNote }); await updateGarment(next.id, { remake: undefined, remakeNote: undefined })
      } catch (e) {
        const c = e instanceof AIError ? e.code : 'server'; if (c === 'server' || c === 'bad_response') { await updateGarment(next.id, { remake: 'failed' }); continue }
        if (c === 'quota') await db.kv.put({ key: 'remakeAfter', value: tomorrowUTC() }); useRemake.setState({ stopped: c }); break
      }
    }
  } finally { busy = false; useRemake.setState({ now: undefined, step: undefined }) }
}
