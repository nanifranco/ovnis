import { expect, it } from 'vitest'
import { db } from '@/db/db'
import { recordWear } from '@/db/repo'
import { forYou, similar } from '@/lib/shopping'
import { hasShape } from '@/ui/shape'
import { fill, wardrobe } from './fixtures'
it('there are always shopping ideas, even with nothing liked or an empty closet', async () => {
  for (const w of [await fill(), await fill([])]) { const l = forYou(w); expect(l).toHaveLength(9); expect(l.every((p) => p.same === 'general' && !p.because && hasShape(p.garment.subcategoryId))).toBe(true); expect(new Set(forYou(w, { n: 36 }).map((p) => p.key)).size).toBe(36) }
})
it('ideas follow what was liked and never repeat what is owned', async () => {
  await fill(); await recordWear(['t2', 'b1', 's2'], '2026-12-01', { rating: 5 }); const l = forYou(await wardrobe(), { temps: { min: 8, max: 24 } }), w = await wardrobe(); expect(l.filter((p) => p.because).length).toBeGreaterThan(4)
  for (const p of l) { if (p.because) expect(['t2', 'b1', 's2']).toContain(p.because.id); expect(similar(w, p.garment, undefined, 0.75)).toEqual([]); expect(p.garment.subcategoryId).not.toBe('sub-sandals'); if (p.example) expect(p.example).toContain(p.garment.id) }
  await db.wearEvents.clear(); await recordWear(['t1', 'b2', 's1'], '2026-12-01', { rating: 5 }); expect(forYou(await wardrobe()).map((p) => p.key)).not.toEqual(l.map((p) => p.key))
})
it('can be narrowed to something specific', async () => { const w = await fill(); const b = forYou(w, { subs: ['sub-boots'], colors: ['brown'] }); expect(b.length).toBeGreaterThan(0); expect(b.every((p) => p.garment.subcategoryId === 'sub-boots' && p.color === 'brown')).toBe(true); expect(forYou(w, { slots: ['outer'] }).every((p) => ['sub-blazer', 'sub-coat', 'sub-trench', 'sub-leather', 'sub-jacket'].includes(p.garment.subcategoryId!))).toBe(true) })
