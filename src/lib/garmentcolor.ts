import type { Garment } from '@/db/types'
import { chroma, familyOf, lightness, undertoneOf } from './color'
import { readColors } from './image'
/** Fields measured from the cut-out itself: no model involved. */
export const colorFields = (c: HTMLCanvasElement): Partial<Garment> => { const r = readColors(c); return r.primary ? { primaryColor: r.primary, secondaryColors: r.secondary, undertone: undertoneOf(r.primary), colorFamily: familyOf(r.primary), saturation: Math.round(chroma(r.primary)), brightness: Math.round(lightness(r.primary)), ...(r.pattern ? { pattern: r.pattern, ...(r.pattern === 'other' ? { unconfirmed: ['pattern'] } : {}) } : {}) } : {} }
