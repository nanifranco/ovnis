import type { Garment, OutfitFeedback } from '@/db/types'
import { familyOf } from './color'
import type { Wardrobe } from './wardrobe'

export const DISLIKE_REASONS = ['Too formal', 'Too casual', 'Too feminine', 'Too masculine', 'Too colorful', 'Too neutral', 'Too boring', 'Too experimental', 'Poor color combination', 'Uncomfortable', 'Bad silhouette', 'Wrong proportions', 'Wrong occasion', 'Repetitive', 'I dislike one garment', 'Does not feel like me', 'Other'] as const
export const LIKE_REASONS = ['The colors', 'The silhouette', 'The combination', 'The mood', 'It suits the occasion', 'How it is layered', 'One piece in particular'] as const
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
export interface Learned { count: number; garments: Map<string, number>; pairs: Map<string, number>; colorPairs: Map<string, number>; aesthetics: Map<string, number>; formality: number; formalityN: number; blocked: Set<string>; disliked: Set<string>; reasons: Map<string, number>; bias: (gs: Garment[], w: Wardrobe) => number }
const V: Record<OutfitFeedback['verdict'], number> = { love: 1, like: 0.55, dislike: -0.8, skip: -0.08 }
export const factsOf = (ids: string[], w: Wardrobe): OutfitFeedback['facts'] => {
  const gs = ids.map((i) => w.garment.get(i)).filter(Boolean) as Garment[]; const f = gs.map((g) => w.formality(g))
  return { colors: [...new Set(gs.map((g) => familyOf(g.primaryColor)).filter(Boolean) as string[])].sort(), formality: f.length ? f.reduce((a, b) => a + b, 0) / f.length : 2.5, aesthetics: [...new Set(gs.flatMap((g) => g.aesthetics ?? []))], silhouette: gs.map((g) => w.slot(g)).filter((s) => ['top', 'bottom', 'fullbody', 'outer'].includes(s)).sort().join('+') }
}
const memo = new WeakMap<object, Learned>()
/** Rebuilt from the stored feedback every time it changes, so removing a row removes its effect. */
export function learn(w: Wardrobe): Learned {
  const hit = memo.get(w); if (hit) return hit
  const L: Learned = { count: 0, garments: new Map(), pairs: new Map(), colorPairs: new Map(), aesthetics: new Map(), formality: 0, formalityN: 0, blocked: new Set(), disliked: new Set(), reasons: new Map(), bias: () => 0 }
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v); const now = Date.now()
  const spread = (ids: string[], v: number, garmentShare: number, colors: string[], aes: string[]) => { for (const i of ids) add(L.garments, i, v * garmentShare); for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) add(L.pairs, pairKey(ids[i], ids[j]), v); for (let i = 0; i < colors.length; i++) for (let j = i + 1; j < colors.length; j++) add(L.colorPairs, `${colors[i]}+${colors[j]}`, v); for (const a of aes) add(L.aesthetics, a, v * 0.5) }
  for (const f of w.t.feedback) {
    const age = 0.5 ** ((now - f.createdAt) / (180 * 864e5)); const v = V[f.verdict] * age; L.count++; for (const r of [...f.reasons, ...(f.liked ?? [])]) add(L.reasons, r, 1)
    // Disliking the styling is not disliking the clothes: the pairing carries the weight, garments barely move.
    spread(f.garmentIds, v, v < 0 ? 0.06 : 0.35, f.reasons.includes('Poor color combination') ? [...f.facts.colors, ...f.facts.colors].slice(0, f.facts.colors.length) : f.facts.colors, f.facts.aesthetics)
    if (f.reasons.includes('Poor color combination')) for (let i = 0; i < f.facts.colors.length; i++) for (let j = i + 1; j < f.facts.colors.length; j++) add(L.colorPairs, `${f.facts.colors[i]}+${f.facts.colors[j]}`, -0.6 * age)
    if (f.dislikedGarmentId) add(L.garments, f.dislikedGarmentId, -1.3 * age)
    if (f.verdict === 'dislike') L.disliked.add([...f.garmentIds].sort().join('|'))
    const d = f.reasons.includes('Too formal') ? -0.5 : f.reasons.includes('Too casual') ? 0.5 : 0; if (d) { L.formality += d * age; L.formalityN++ }
  }
  for (const e of w.t.wearEvents) { if (!e.garmentIds.length) continue; L.count++; const v = e.rating ? (e.rating - 2.5) / 1.6 : 0.45; spread(e.garmentIds, v * 1.4, v < 0 ? 0.1 : 0.4, factsOf(e.garmentIds, w).colors, []) } // worn beats liked
  const manual = w.t.style.garmentOverrides ?? {}; for (const [k, v] of Object.entries(manual)) { if (v <= -3) L.blocked.add(k); else L.garments.set(k, v) }
  L.bias = (gs, wd) => { const f = factsOf(gs.map((g) => g.id), wd); let s = 0, n = 0; for (let i = 0; i < f.colors.length; i++) for (let j = i + 1; j < f.colors.length; j++) { s += Math.max(-1, Math.min(1, L.colorPairs.get(`${f.colors[i]}+${f.colors[j]}`) ?? 0)); n++ } for (const a of f.aesthetics) { s += Math.max(-1, Math.min(1, L.aesthetics.get(a) ?? 0)); n++ } if (L.formalityN) { s += Math.sign(L.formality) * Math.max(-1, Math.min(1, f.formality - 2.8)) * Math.min(1, Math.abs(L.formality)); n++ } return n ? s / n : 0 }
  memo.set(w, L); return L
}
