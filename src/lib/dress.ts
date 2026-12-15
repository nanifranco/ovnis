/** How well each garment suits one of four ways of dressing, by day or by night. Plain rules, so the choice visibly changes the result. */
import type { Garment } from '@/db/types'
import { chroma, lightness } from './color'
import type { Wardrobe } from './wardrobe'
export type Dress = 'casual' | 'smart' | 'formal' | 'elegant'
export type Time = 'day' | 'night'
export const DRESS: [Dress, string][] = [['casual', 'Casual'], ['smart', 'Smart casual'], ['formal', 'Formal'], ['elegant', 'Elegant']]
const COL: Record<Dress, number> = { casual: 0, smart: 1, formal: 2, elegant: 3 }
const FIT: Record<string, [casual: number, smart: number, formal: number, elegant: number]> = {
  tshirt: [1, 0.5, 0.05, 0.15], blouse: [0.35, 0.85, 0.85, 1], shirt: [0.5, 1, 1, 0.7], tank: [0.95, 0.3, 0.05, 0.3], polo: [0.8, 0.9, 0.25, 0.2], bodysuit: [0.6, 0.6, 0.4, 0.8], knitwear: [0.6, 1, 0.75, 0.75], sweater: [0.9, 0.75, 0.3, 0.3], cardigan: [0.8, 0.9, 0.4, 0.5], sweatshirt: [1, 0.2, 0, 0.05], hoodie: [1, 0.1, 0, 0],
  jeans: [1, 0.6, 0.05, 0.15], trousers: [0.5, 1, 0.9, 0.75], shorts: [1, 0.25, 0, 0.1], skirt: [0.5, 0.85, 0.65, 0.95], leggings: [0.8, 0.1, 0, 0], tailored: [0.15, 0.9, 1, 0.85],
  dress: [0.5, 0.7, 0.65, 1], jumpsuit: [0.5, 0.75, 0.6, 0.9], set: [0.5, 0.8, 0.6, 0.7], suit: [0, 0.5, 1, 0.8], special: [0, 0.2, 0.75, 1],
  blazer: [0.3, 1, 1, 0.8], jacket: [1, 0.6, 0.15, 0.2], coat: [0.5, 0.85, 1, 1], trench: [0.5, 0.95, 0.95, 0.9], vest: [0.5, 0.85, 0.6, 0.5], leather: [0.9, 0.7, 0.1, 0.5], rainwear: [0.8, 0.4, 0.2, 0.1],
  sneakers: [1, 0.5, 0, 0.05], loafers: [0.5, 1, 0.95, 0.7], boots: [0.7, 0.85, 0.5, 0.6], heels: [0.1, 0.6, 0.85, 1], flats: [0.6, 0.9, 0.7, 0.85], sandals: [0.95, 0.4, 0.1, 0.5], athletic: [1, 0.1, 0, 0],
  handbag: [0.5, 0.9, 0.9, 1], backpack: [1, 0.5, 0.05, 0], beltacc: [0.6, 0.8, 0.8, 0.6], hat: [0.9, 0.4, 0.05, 0.1], scarf: [0.6, 0.8, 0.8, 0.9], tie: [0, 0.4, 1, 0.3], sunglasses: [0.9, 0.7, 0.5, 0.6], watch: [0.6, 0.9, 1, 0.8], necklace: [0.5, 0.7, 0.6, 1], earrings: [0.5, 0.7, 0.7, 1], ring: [0.6, 0.7, 0.7, 0.9], bracelet: [0.6, 0.7, 0.6, 0.9],
}
/** Below this, a garment is left out while the closet has something better for the same place. */
export const FITS = 0.45
export function dressFit(w: Wardrobe, g: Garment, d?: Dress, time?: Time): number {
  const key = (g.subcategoryId ?? '').replace(/^sub-/, ''), f = w.formality(g), text = `${g.material ?? ''} ${g.fabric ?? ''} ${g.name}`; let v = 0.6
  if (d) {
    const own = w.sub(g)?.formality, near = { casual: 1.5, smart: 3, formal: 4.4, elegant: 4 }[d]; v = FIT[key]?.[COL[d]] ?? 1 - Math.abs(f - near) / 3
    if (g.formality != null && own != null) v += { casual: -0.2, smart: g.formality < 3 ? 0.1 : -0.05, formal: 0.25, elegant: 0.2 }[d] * (g.formality - own) // the person's own mark wins over the type
    const busy = !!g.pattern && !['solid', 'textured'].includes(g.pattern); if (busy) v += { casual: 0.08, smart: 0, formal: -0.32, elegant: -0.15 }[d]
    if (g.primaryColor) { const loud = chroma(g.primaryColor) > 45; if (d === 'formal' && loud) v -= 0.2; if (d === 'casual' && key !== 'jeans' && loud) v += 0.05 }
    if (/silk|satin|seda|sat[eé]n|velvet|terciopelo|lace|encaje/i.test(text)) v += { casual: -0.2, smart: 0, formal: 0.05, elegant: 0.15 }[d]; if (/denim|mezclilla/i.test(text) && key !== 'jeans') v += d === 'casual' ? 0.2 : d === 'smart' ? 0 : -0.35
    if (g.aesthetics?.some((a) => /elegant|elegante/i.test(a))) v += d === 'elegant' ? 0.15 : d === 'casual' ? -0.1 : 0
  }
  return Math.max(0, Math.min(1, v + timeFit(w, g, time)))
}
/** Night likes dark, shine and heels; day likes light colours and comfortable shoes. */
function timeFit(w: Wardrobe, g: Garment, time?: Time): number {
  if (!time) return 0; const key = (g.subcategoryId ?? '').replace(/^sub-/, ''), slot = w.slot(g), l = g.primaryColor ? lightness(g.primaryColor) : undefined; let v = 0
  if (l !== undefined && slot !== 'shoes') v += time === 'night' ? (l < 32 ? 0.16 : l > 68 ? -0.16 : 0) : l > 62 ? 0.14 : l < 22 ? -0.14 : 0
  if (time === 'night') { if (slot === 'eyewear' || key === 'hat') v -= 0.6; if (key === 'heels' || key === 'boots') v += 0.1; if (key === 'sneakers' || key === 'athletic') v -= 0.1; if (/silk|satin|seda|sat[eé]n|velvet|terciopelo|sequin|lentejuela/i.test(`${g.material ?? ''} ${g.fabric ?? ''}`)) v += 0.12 } else if (key === 'heels') v -= 0.12
  return v
}
