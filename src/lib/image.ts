/** Browser side of the image pipeline. Originals are stored byte for byte and never rewritten. */
import { db } from '@/db/db'
import { putBlob } from '@/db/repo'
import type { GarmentImage, ImageKind } from '@/db/types'
import { dominantColors } from './color'
import { stamp } from './id'
import { attachedParts, bbox, correct, dHash, maskReview, refineMask, symmetryAngle, type Adjust, type Raster } from './imaging'

export const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/gif'
export const MAX_BYTES = 40 * 1024 * 1024
export class ImageError extends Error { constructor(public code: 'type' | 'size' | 'decode' | 'small') { super(code) } }
export const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
export const toBlob = (c: HTMLCanvasElement, type = 'image/webp', q = 0.88) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new ImageError('decode'))), type, q))
export async function decode(b: Blob): Promise<ImageBitmap> {
  if (b.size > MAX_BYTES) throw new ImageError('size')
  if (b.type && !b.type.startsWith('image/')) throw new ImageError('type')
  let bm: ImageBitmap; try { bm = await createImageBitmap(b, { imageOrientation: 'from-image' }) } catch { throw new ImageError('decode') }
  if (Math.min(bm.width, bm.height) < 40) throw new ImageError('small'); return bm
}
export function fit(src: CanvasImageSource & { width: number; height: number }, max: number) { const k = Math.min(1, max / Math.max(src.width, src.height)); const c = canvas(src.width * k, src.height * k); const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c }
const pixels = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height)
const squash = (c: CanvasImageSource, w: number, h: number) => { const o = canvas(w, h); const x = o.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); return o }
export const phashOf = (c: HTMLCanvasElement) => dHash(pixels(squash(squash(c, 72, 64), 9, 8)).data)

export interface Stored { blobId: string; viewId: string; thumbId: string; width: number; height: number; phash: string }
export async function storeImage(b: Blob, keepFull = true): Promise<Stored> {
  const bm = await decode(b); const view = fit(bm, 1400), thumb = fit(view, 420)
  const alpha = b.type === 'image/png' || b.type === 'image/webp'; const t = alpha ? 'image/webp' : 'image/jpeg'
  const full = keepFull || Math.max(bm.width, bm.height) <= 2400 ? b : await toBlob(fit(bm, 2400), 'image/jpeg', 0.92)
  const [blobId, viewId, thumbId] = await Promise.all([putBlob(full), toBlob(view, t, 0.88).then(putBlob), toBlob(thumb, t, 0.82).then(putBlob)])
  const r = { blobId, viewId, thumbId, width: bm.width, height: bm.height, phash: phashOf(thumb) }; bm.close(); return r
}
export async function addGarmentImage(garmentId: string, b: Blob, kind: ImageKind, opt: Partial<GarmentImage> & { keepFull?: boolean; prefer?: boolean } = {}): Promise<GarmentImage> {
  const { keepFull, prefer, ...rest } = opt; const { phash, ...s } = await storeImage(b, keepFull ?? true)
  const row: GarmentImage = { ...stamp(), garmentId, kind, source: 'camera', sort: Date.now(), ...s, ...rest }
  await db.transaction('rw', [db.garmentImages, db.garments], async () => {
    await db.garmentImages.add(row); const g = await db.garments.get(garmentId)
    await db.garments.update(garmentId, { ...(prefer || !g?.preferredImageId ? { preferredImageId: row.id } : {}), ...(kind === 'cutout' || !g?.phash ? { phash } : {}), updatedAt: Date.now() })
  }); return row
}

// ---------- cut-out
let worker: Worker | undefined; let seq = 0; const waiting = new Map<number, { ok: (m: Float32Array) => void; no: (e: Error) => void }>()
function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('./cutout.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); data.error ? w?.no(new Error(data.error)) : w?.ok(data.mask) }
  worker.onerror = () => { waiting.forEach((w) => w.no(new Error('worker'))); waiting.clear(); worker?.terminate(); worker = undefined }
  return worker
}
export interface Segmented { img: Raster; mask: Float32Array; review: string[]; extra: Float32Array }
const WORK = 1100
export async function segment(b: Blob): Promise<Segmented> {
  const bm = await decode(b); const c = fit(bm, WORK); bm.close(); const img = pixels(c); const small = pixels(squash(c, 320, 320)); const id = ++seq
  const raw = (d: ImageData): Raster => ({ data: d.data, width: d.width, height: d.height })
  const mask = await new Promise<Float32Array>((ok, no) => { waiting.set(id, { ok, no }); getWorker().postMessage({ id, small: raw(small), img: raw(img) }) })
  const at = attachedParts(raw(img), mask); const review = maskReview(mask, img.width, img.height); if (at.share > 0.04) review.push('left_out')
  return { img: raw(img), mask, review, extra: at.extra }
}
/** Applies the sliders to a segmented photo and lays it out on the standard catalogue canvas. */
export function compose(s: Segmented, a: Adjust, W = 1000, H = 1250): HTMLCanvasElement {
  const { width: w, height: h } = s.img; const m = refineMask(s.mask, a, w, h, s.extra); const px = { data: new Uint8ClampedArray(s.img.data), width: w, height: h }
  correct(px, m, a); for (let i = 0; i < m.length; i++) px.data[i * 4 + 3] = Math.round(m[i] * 255)
  const c = canvas(w, h); c.getContext('2d')!.putImageData(new ImageData(px.data as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0)
  const ang = a.rotate + (a.align ? symmetryAngle(m, w, h) : 0); let src = c, mm = m, sw = w, sh = h
  if (ang) { const D = Math.ceil(Math.hypot(w, h)); src = canvas(D, D); const x = src.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.translate(D / 2, D / 2); x.rotate((ang * Math.PI) / 180); x.drawImage(c, -w / 2, -h / 2); const p = pixels(src).data; mm = new Float32Array(D * D); for (let i = 0; i < mm.length; i++) mm[i] = p[i * 4 + 3] / 255; sw = sh = D }
  const out = canvas(W, H), bb = bbox(mm, sw, sh); if (!bb) return out
  const k = Math.min((W * (1 - 2 * a.margin)) / bb.w, (H * (1 - 2 * a.margin)) / bb.h); const x = out.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(src, bb.x, bb.y, bb.w, bb.h, (W - bb.w * k) / 2, (H - bb.h * k) / 2, bb.w * k, bb.h * k); return out
}
export interface ColorRead { primary?: string; secondary: string[]; palette: { hex: string; share: number }[]; pattern?: string; patternConfidence?: number }
export function readColors(c: HTMLCanvasElement): ColorRead {
  const p = dominantColors(pixels(fit(c, 300)).data); const sec = p.slice(1).filter((x) => x.share > 0.08)
  return { primary: p[0]?.hex, secondary: sec.slice(0, 3).map((x) => x.hex), palette: p.map(({ hex, share }) => ({ hex, share })), pattern: p[0] ? (p[0].share > 0.93 ? 'solid' : p[0].share < 0.78 ? 'other' : undefined) : undefined, patternConfidence: p[0]?.share }
}
export async function paletteOf(b: Blob) { const bm = await decode(b); const r = readColors(fit(bm, 300)); bm.close(); return r.palette.slice(0, 6) }
export async function sampleColor(b: Blob, fx: number, fy: number): Promise<string> { const bm = await decode(b); const c = fit(bm, 600); bm.close(); const x = Math.round(fx * c.width), y = Math.round(fy * c.height); const d = c.getContext('2d')!.getImageData(Math.max(0, x - 4), Math.max(0, y - 4), 9, 9).data; return dominantColors(d, 1)[0]?.hex ?? '#808080' }
export async function toDataURL(b: Blob, max = 1024, type = 'image/jpeg'): Promise<string> { const bm = await decode(b); const c = fit(bm, max); bm.close(); if (type === 'image/jpeg') { const o = canvas(c.width, c.height), x = o.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0); return o.toDataURL(type, 0.88) } return c.toDataURL(type) }
export const dataURLtoBlob = async (u: string) => (await fetch(u)).blob()
