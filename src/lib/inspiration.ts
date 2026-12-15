import type { InspirationAnalysis, InspirationImage } from '@/db/types'
import { familyOf } from './color'
import { percentages } from './analytics'
import { lookScore, pieceMatch } from './engine'
import type { Wardrobe } from './wardrobe'
export const imagesIn = (w: Wardrobe, boardIds?: string[]): InspirationImage[] => w.t.inspiration.filter((i) => (boardIds?.length ? i.boardIds.some((b) => boardIds.includes(b)) : !i.boardIds.length || i.boardIds.some((b) => !w.board.get(b)?.excluded)))
export interface Count { key: string; n: number; pct: number; images: string[] }
/** Aggregates what has actually been analysed; `pending` says how many images have not. */
export function profile(w: Wardrobe, boardIds?: string[]) {
  const imgs = imagesIn(w, boardIds); const as = imgs.map((i) => w.analysisOf(i.id)).filter(Boolean) as InspirationAnalysis[]; const detailed = as.filter((a) => a.pieces.length)
  const tally = (f: (a: InspirationAnalysis) => (string | undefined)[], weight?: (a: InspirationAnalysis, k: string) => number): Count[] => { const m = new Map<string, { n: number; s: Set<string> }>(); for (const a of as) for (const k of new Set(f(a))) if (k) { const x = m.get(k) ?? { n: 0, s: new Set() }; x.n += weight ? weight(a, k) : 1; x.s.add(a.imageId); m.set(k, x) } const l = [...m].sort((a, b) => b[1].n - a[1].n); const p = percentages(l.map((x) => x[1].n)); return l.map(([key, v], i) => ({ key, n: v.n, pct: p[i], images: [...v.s] })) }
  return {
    images: imgs.length, analysed: as.length, detailed: detailed.length, pending: imgs.filter((i) => !w.analysisOf(i.id)?.pieces.length),
    colors: tally((a) => (a.pieces.some((p) => p.color) ? a.pieces.map((p) => familyOf(p.color)) : a.palette.map((p) => familyOf(p.hex))), (a, k) => (a.pieces.some((p) => p.color) ? a.pieces.filter((p) => familyOf(p.color) === k).length / a.pieces.length : a.palette.filter((p) => familyOf(p.hex) === k).reduce((s, p) => s + p.share, 0))),
    garments: tally((a) => a.pieces.map((p) => p.subcategoryId)), aesthetics: tally((a) => a.aesthetics.map((x) => x.toLowerCase())), silhouettes: tally((a) => a.silhouettes ?? []), techniques: tally((a) => a.techniques ?? []), textures: tally((a) => a.textures ?? []),
    formulas: tally((a) => [a.pieces.filter((p) => p.subcategoryId && ['top', 'midlayer', 'bottom', 'fullbody', 'outer', 'shoes'].includes(p.slot)).map((p) => p.subcategoryId!).sort().join('+')].filter((x) => x.includes('+'))),
    formality: (() => { const f = as.filter((a) => a.formality); return f.length ? f.reduce((s, a) => s + a.formality!, 0) / f.length : undefined })(),
  }
}
export interface Coverage { imageId: string; score: number; have: number; total: number; missing: string[] }
/** For each analysed look: how many of its pieces the closet can cover today. */
export function coverage(w: Wardrobe, boardIds?: string[]): Coverage[] {
  const base = w.usable(); return imagesIn(w, boardIds).flatMap((i) => { const a = w.analysisOf(i.id); if (!a || a.pieces.length < 2) return []; const r = lookScore(w, base, a.pieces); return [{ imageId: i.id, score: r.score, have: r.rows.filter((x) => x.score >= 0.7).length, total: r.rows.length, missing: r.rows.filter((x) => x.score < 0.7).map((x) => x.piece.subcategoryId ?? x.piece.slot) }] }).sort((a, b) => b.score - a.score)
}
/** Overlap between two distributions (0..1): the shared part of each share. */
export const overlap = (a: { key: string; pct: number }[], b: { key: string; pct: number }[]) => a.reduce((s, x) => s + Math.min(x.pct, b.find((y) => y.key === x.key)?.pct ?? 0), 0) / 100
export const bestFor = (w: Wardrobe, p: InspirationAnalysis['pieces'][number], focus: 'all' | 'color' | 'shape', n = 4) => w.usable().map((g) => ({ g, s: pieceMatch(g, p, w, focus) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n)
