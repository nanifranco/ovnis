import { expect, it } from 'vitest'
import { db } from '@/db/db'
import { recordWear } from '@/db/repo'
import { forYou, similar } from '@/lib/shopping'
import { fill, wardrobe } from './fixtures'
it('shopping ideas follow what was liked and never repeat what is owned', async () => {
  let w = await fill(); expect(forYou(w)).toEqual([])
  await recordWear(['t2', 'b1', 's2'], '2026-12-01', { rating: 5 }); w = await wardrobe(); const l = forYou(w, 8, { min: 8, max: 24 }); expect(l.length).toBeGreaterThan(3); expect(new Set(l.map((p) => p.garment.subcategoryId)).size).toBe(l.length)
  for (const p of l) { expect(['t2', 'b1', 's2']).toContain(p.because.id); expect(similar(w, p.garment, undefined, 0.75)).toEqual([]); expect(p.combos).toBeGreaterThan(0); expect(p.example).toContain(p.garment.id); expect(p.garment.subcategoryId).not.toBe('sub-sandals') }
  await db.wearEvents.clear(); await recordWear(['t1', 'b2', 's1'], '2026-12-01', { rating: 5 }); const casual = forYou(await wardrobe()); expect(casual.map((p) => p.key)).not.toEqual(l.map((p) => p.key)); console.log(l.map((p) => p.key + ' <' + p.because.name), casual.map((p) => p.key + ' <' + p.because.name))
})
