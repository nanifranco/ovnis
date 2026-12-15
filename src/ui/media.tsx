import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { db } from '@/db/db'
import type { CanvasItem, Garment, Slot } from '@/db/types'
import { useW } from '@/state/data'
import { t } from '@/i18n'
import type { Wardrobe } from '@/lib/wardrobe'
import { lightness } from '@/lib/color'
import { useRemake } from '@/ai/remake'
import { cx } from './kit'
import { hasShape, Shape } from './shape'

const urls = new Map<string, string>(), loading = new Map<string, Promise<string | undefined>>()
export async function urlOf(id: string): Promise<string | undefined> {
  const u = urls.get(id); if (u) { urls.delete(id); urls.set(id, u); return u }
  let p = loading.get(id); if (!p) { p = db.blobs.get(id).then((r) => { loading.delete(id); if (!r) return undefined; const x = URL.createObjectURL(new Blob([r.data], { type: r.type })); urls.set(id, x); if (urls.size > 600) { const [k, v] = urls.entries().next().value!; urls.delete(k); URL.revokeObjectURL(v) } return x }); loading.set(id, p) } return p
}
export function useUrl(id?: string) { const [u, set] = useState(() => (id ? urls.get(id) : undefined)); useEffect(() => { let on = true; if (!id) set(undefined); else void urlOf(id).then((x) => on && set(x)); return () => { on = false } }, [id]); return u }
/** Loads the blob only once the frame is near the viewport. */
export function Img({ id, alt, className, fit = 'contain', eager }: { id?: string; alt: string; className?: string; fit?: 'contain' | 'cover'; eager?: boolean }) {
  const r = useRef<HTMLDivElement>(null), [near, setNear] = useState(!!eager || (!!id && urls.has(id))); const u = useUrl(near ? id : undefined)
  useEffect(() => { if (near || !r.current) return; const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '500px' }); o.observe(r.current); return () => o.disconnect() }, [near])
  return <div ref={r} className={cx('overflow-hidden', !u && id && 'skeleton', className)}>{u && <img src={u} alt={alt} draggable={false} className={cx('size-full', fit === 'cover' ? 'object-cover' : 'object-contain')} />}</div>
}
/** A garment without a photo is shown as its recorded colour and name, never as a stand-in picture. */
export const Plain = ({ name, color, className }: { name: string; color?: string; className?: string }) => <div className={cx('flex items-end overflow-hidden p-[8%]', className)} style={{ background: color ?? '#E8E2DA', color: color && lightness(color) < 55 ? '#FCFBF9' : '#222' }}><span className="line-clamp-3 font-serif text-[13px] leading-tight">{name}</span></div>
export const GarmentImg = ({ g, full, cut, className, eager }: { g: Garment; full?: boolean; cut?: boolean; className?: string; eager?: boolean }) => { const w = useW(); const i = cut ? w.cutout(g) : w.display(g); const raw = i && i.kind !== 'cutout' && i.kind !== 'enhanced'; return i ? <Img id={full ? i.viewId : i.thumbId} alt={g.name} fit={raw && !cut ? 'cover' : 'contain'} className={className} eager={eager} /> : <Plain name={g.name} color={g.primaryColor} className={className} /> }
export function Tile({ g, to, selected, onSelect, caption }: { g: Garment; to?: string; selected?: boolean; onSelect?: () => void; caption?: ReactNode }) {
  const now = useRemake((s) => s.now)
  const body = <><div className={cx('relative aspect-[4/5] bg-warm transition-shadow', selected && 'shadow-[0_0_0_2px_var(--color-ink)]')}><GarmentImg g={g} className="size-full" />{g.favorite && <Heart size={15} className="absolute right-2.5 top-2.5 text-wine" fill="currentColor" aria-label={t('Favourite')} />}{(g.remake || g.id === now) && <span className={cx('absolute left-0 top-0 bg-ink px-2 py-1 text-[12px] text-warm')}>{t(g.id === now ? 'Redoing it…' : g.remake === 'failed' ? 'Could not redo it' : 'Waiting for AI')}</span>}{g.status !== 'available' && <span className="absolute bottom-0 left-0 bg-ivory px-2 py-1 text-[12px]">{t(g.status)}</span>}</div><div className="mt-2 min-w-0"><div className="truncate text-[14px]">{g.name}</div><div className="truncate text-[13px] text-muted">{caption ?? g.brand ?? ' '}</div></div></>
  return onSelect ? <button type="button" aria-pressed={selected} onClick={onSelect} className="block min-w-0 text-left">{body}</button> : <Link to={to ?? `/closet/${g.id}`} className="block min-w-0">{body}</Link>
}
export const Rail = ({ ids, caption }: { ids: string[]; caption?: (g: Garment) => ReactNode }) => { const w = useW(); return <div className="scroll-x -mx-5 gap-3 px-5 md:mx-0 md:gap-5 md:px-0">{ids.map((i) => w.garment.get(i)).filter((g): g is Garment => !!g).map((g) => <div key={g.id} className="w-[42vw] max-w-[180px] shrink-0 snap-start"><Tile g={g} caption={caption?.(g)} /></div>)}</div> }

// ---------- flat lay
const P = (x: number, y: number, w: number, z: number, rot = 0): CanvasItem => ({ x, y, w, z, rot })
/** Places garments the way a stylist lays them on a table: layers to one side, shoes low, small things in the gaps. */
export function autoLayout(slots: Slot[]): CanvasItem[] {
  const has = (s: Slot) => slots.includes(s), layered = has('outer') || (has('midlayer') && has('top')), n: Partial<Record<Slot, number>> = {}
  return slots.map((s) => {
    const k = (n[s] = (n[s] ?? 0) + 1) - 1, d = k * 0.07
    switch (s) {
      case 'outer': return P(0.7 - d, 0.31 + d, 0.56, 2)
      case 'midlayer': return has('outer') ? P(0.5, 0.36 + d, 0.42, 3) : has('top') ? P(0.69, 0.3 + d, 0.5, 3) : P(0.5, 0.27, 0.54, 4)
      case 'top': return layered ? P(0.29 + d, 0.26 + d, 0.48, 4) : P(0.5 + d, 0.26 + d, 0.54, 4)
      case 'fullbody': return layered ? P(0.33 + d, 0.5, 0.72, 4) : P(0.48 + d, 0.48, 0.86, 4)
      case 'bottom': return layered ? P(0.31 + d, 0.71, 0.54, 3) : P(0.5 + d, 0.71, 0.56, 3)
      case 'shoes': return P(0.79, 0.85 - d, 0.31, 6)
      case 'bag': return layered ? P(0.6, 0.71 + d, 0.27, 5) : P(0.16, 0.6 + d, 0.28, 5)
      case 'belt': return P(0.12, 0.47 + d, 0.19, 5)
      case 'scarf': return P(0.9, 0.12 + d, 0.2, 5)
      case 'headwear': return P(0.12, 0.1 + d, 0.2, 5)
      case 'eyewear': return P(0.87, 0.64 + d, 0.16, 7)
      default: return P(0.88 - k * 0.14, 0.53, 0.13, 7)
    }
  })
}
export interface LayItem { id: string; name: string; color?: string; imageId?: string; thumbId?: string; /** Kind of garment, only for an idea of something to buy. */ shape?: string; canvas: CanvasItem }
export function layItems(w: Wardrobe, ids: string[], saved?: Map<string, CanvasItem | undefined>, snap?: Map<string, { name: string; color?: string; thumbId?: string; slot?: Slot }>): LayItem[] {
  const gs = ids.map((id) => ({ id, g: w.garment.get(id), s: snap?.get(id) })); const L = autoLayout(gs.map(({ g, s }) => (g ? w.slot(g) : s?.slot ?? 'other')))
  return gs.map(({ id, g, s }, i) => { const im = g && w.cutout(g); return { id, name: g?.name ?? s?.name ?? '—', color: g?.primaryColor ?? s?.color, imageId: im?.viewId, thumbId: im?.thumbId ?? s?.thumbId, canvas: saved?.get(id) ?? L[i] } })
}
export const itemStyle = (c: CanvasItem) => ({ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, aspectRatio: '4/5', transform: `translate(-50%,-50%) rotate(${c.rot}deg)`, zIndex: c.z })
export function FlatLay({ ids, items, bg = '#FCFBF9', className, full, label }: { ids?: string[]; items?: LayItem[]; bg?: string; className?: string; full?: boolean; label?: string }) {
  const w = useW(); const l = items ?? layItems(w, ids ?? []); return <div role="img" aria-label={label ?? l.map((x) => x.name).join(', ')} className={cx('relative isolate aspect-[4/5] overflow-hidden', className)} style={{ background: bg }}>{l.map((x) => <div key={x.id} className="absolute" style={itemStyle(x.canvas)}>{x.thumbId ? <Img id={full ? x.imageId ?? x.thumbId : x.thumbId} alt="" className="size-full !bg-none" eager={full} /> : hasShape(x.shape) ? <Shape sub={x.shape!} color={x.color} className="size-full" /> : <Plain name={x.name} color={x.color} className="mx-auto h-[84%] w-[78%]" />}</div>)}</div>
}
export const OutfitLay = ({ id, className, full }: { id: string; className?: string; full?: boolean }) => { const w = useW(), its = w.itemsOf(id), o = w.t.outfits.find((x) => x.id === id); return <FlatLay className={className} full={full} bg={o?.background} label={o?.name} items={layItems(w, its.map((i) => i.garmentId), new Map(its.map((i) => [i.garmentId, i.canvas])), new Map(its.map((i) => [i.garmentId, i.snapshot])))} /> }
/** Renders a flat lay to a real image file, at full resolution. */
export async function renderLay(items: LayItem[], bg: string, texts: { text: string; x: number; y: number; size: number }[] = [], W = 1600, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob> {
  const H = W * 1.25, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; if (bg !== 'transparent' || type === 'image/jpeg') { x.fillStyle = bg === 'transparent' ? '#fff' : bg; x.fillRect(0, 0, W, H) } await document.fonts.ready
  for (const i of [...items].sort((a, b) => a.canvas.z - b.canvas.z)) {
    const w = i.canvas.w * W, h = w * 1.25; x.save(); x.translate(i.canvas.x * W, i.canvas.y * H); x.rotate((i.canvas.rot * Math.PI) / 180); const id = i.imageId ?? i.thumbId; const u = id && (await urlOf(id))
    if (u) { const im = new Image(); im.src = u; await im.decode(); const k = Math.min(w / im.width, h / im.height); x.drawImage(im, (-im.width * k) / 2, (-im.height * k) / 2, im.width * k, im.height * k) } else { x.fillStyle = i.color ?? '#E8E2DA'; x.fillRect(-w * 0.39, -h * 0.42, w * 0.78, h * 0.84); x.fillStyle = i.color && lightness(i.color) < 55 ? '#FCFBF9' : '#222'; x.font = `${W * 0.018}px "Bodoni Moda Variable", serif`; x.fillText(i.name, -w * 0.34, h * 0.36, w * 0.7) } x.restore()
  }
  x.fillStyle = '#222'; x.textAlign = 'center'; for (const s of texts) { x.font = `${s.size * W}px "Bodoni Moda Variable", serif`; s.text.split('\n').forEach((l, n) => x.fillText(l, s.x * W, s.y * H + n * s.size * W * 1.2)) }
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('export'))), type, 0.92))
}
