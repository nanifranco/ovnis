import { dressFit, type Dress, type Time } from '@/lib/dress'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { createGarment, recordWear } from '@/db/repo'
import { comboKey, countCombos, lookScore, suggest, hoursRequest } from '@/lib/engine'
import { factsOf, learn } from '@/lib/learning'
import { stamp } from '@/lib/id'
import { parseRequest } from '@/lib/nlp'
import { answer } from '@/lib/assistant'
import type { Wardrobe } from '@/lib/wardrobe'
import { fill, wardrobe } from './fixtures'
let w: Wardrobe; beforeEach(async () => { w = await fill() })
const slots = (ids: string[]) => ids.map((i) => w.slot(w.garment.get(i)!))
describe('outfit engine', () => {
  it('only uses owned, available garments of kinds that belong in an outfit', async () => {
    await db.garments.update('b2', { status: 'laundry' }); await db.garments.update('t3', { status: 'archived' }); w = await wardrobe()
    for (let seed = 1; seed < 25; seed++) for (const o of suggest(w, { count: 5, seed, mode: 'surprise' }).outfits) for (const i of o.ids) { expect(w.garment.has(i)).toBe(true); expect(['b2', 't3', 'x1']).not.toContain(i) }
  })
  it('builds complete, distinct outfits', () => { const r = suggest(w, { count: 6 }); expect(r.outfits).toHaveLength(6); expect(new Set(r.outfits.map((o) => comboKey(o.ids))).size).toBe(6); for (const o of r.outfits) { const s = slots(o.ids); expect(s.includes('fullbody') || (s.includes('top') && s.includes('bottom'))).toBe(true); expect(s).toContain('shoes') } })
  it('keeps locked garments in every result', () => { for (let seed = 1; seed < 15; seed++) for (const o of suggest(w, { locked: ['t4', 's1'], count: 4, seed }).outfits) { expect(o.ids).toContain('t4'); expect(o.ids).toContain('s1'); expect(slots(o.ids).filter((s) => s === 'top')).toHaveLength(1) } })
  it('adds outerwear in the cold and leaves it out in the heat', () => { expect(suggest(w, { temp: 4, count: 4 }).outfits.every((o) => slots(o.ids).includes('outer'))).toBe(true); expect(suggest(w, { temp: 30, count: 4 }).outfits.every((o) => !slots(o.ids).includes('outer'))).toBe(true) })
  it('rules out heels for long walks', () => { for (const o of suggest(w, { steps: 15000, count: 10 }).outfits) expect(o.ids).not.toContain('s3') })
  it('is deterministic for a seed', () => { expect(suggest(w, { seed: 7 }).outfits.map((o) => o.ids)).toEqual(suggest(w, { seed: 7 }).outfits.map((o) => o.ids)) })
  it('says what is missing instead of inventing it', async () => { await db.garments.bulkDelete(['s1', 's2', 's3']); w = await wardrobe(); const r = suggest(w); expect(r.missing.some((m) => /shoes/.test(m.key))).toBe(true); expect(r.outfits.length).toBeGreaterThan(0) })
  it('returns nothing for an empty closet', async () => { w = await fill([]); expect(suggest(w).outfits).toEqual([]) })
  it('finds a statement piece that has gone unworn', async () => { for (const o of suggest(w, { statementUnwornDays: 90 }).outfits) expect(o.ids).toContain('t4'); await recordWear(['t4']); w = await wardrobe(); const r = suggest(w, { statementUnwornDays: 90 }); expect(r.missing.some((m) => /statement/.test(m.key))).toBe(true) })
  it('counts only combinations that include the required piece', () => { const r = countCombos(w, w.usable(), 'b1'); expect(r.count).toBeGreaterThan(0); expect(r.examples.every((e) => e.includes('b1'))).toBe(true) })
  it('scores a look by type and colour', () => { const same = lookScore(w, [w.garment.get('b1')!], [{ slot: 'bottom', subcategoryId: 'sub-trousers', color: '#121212' }]); expect(same.score).toBeCloseTo(1); expect(lookScore(w, [w.garment.get('b2')!], [{ slot: 'bottom', subcategoryId: 'sub-trousers', color: '#121212' }]).score).toBeLessThan(0.7) })
})
describe('what are you dressing for', () => {
  const used = (dress: Dress, time: Time = 'day') => new Set([1, 2, 3, 4].flatMap((seed) => suggest(w, { dress, time, seed, count: 3, temp: 20 }).outfits.flatMap((o) => o.ids)))
  it('each style uses its own kind of clothes', () => { const c = used('casual'), f = used('formal'), e = used('elegant', 'night'); for (const x of ['t1', 'b2', 's1']) { expect(c.has(x), x).toBe(true); expect(f.has(x), x).toBe(false); expect(e.has(x), x).toBe(false) } expect(e.has('d1') || e.has('s3')).toBe(true); expect(c.has('s3')).toBe(false) })
  it('night is darker than day', () => { const light = (t: Time) => { const l = [...used('smart', t)].filter((i) => w.slot(w.garment.get(i)!) === 'top').map((i) => dressFit(w, w.garment.get(i)!, 'smart', t)); return l.length }; expect(light('day')).toBeGreaterThan(0); const n = w.garment.get('t3')!, b = w.garment.get('t2')!; expect(dressFit(w, n, 'elegant', 'night') - dressFit(w, n, 'elegant', 'day')).toBeGreaterThan(0.1); expect(dressFit(w, b, 'smart', 'day')).toBeGreaterThan(dressFit(w, b, 'smart', 'night')) })
  it('says when the closet has nothing for a style', async () => { await db.garments.bulkDelete(['s2', 's3']); w = await wardrobe(); const r = suggest(w, { dress: 'formal', time: 'day', temp: 20 }); expect(r.outfits.length).toBeGreaterThan(0); expect(r.missing.some((m) => /shoes really suits/.test(m.key))).toBe(true) })
  it('reads the hours of that part of the day', () => { const hs = Array.from({ length: 24 }, (_, i) => ({ at: `2026-12-15T${String(i).padStart(2, '0')}:00`, feels: i, rain: i > 20 ? 80 : 0 })); expect(hoursRequest(hs, 'day')).toEqual({ temp: 14, rain: false }); expect(hoursRequest(hs, 'night')).toEqual({ temp: 21, rain: true }) })
})
describe('preference learning', () => {
  const fb = (ids: string[], verdict: 'love' | 'dislike', o = {}) => db.feedback.add({ ...stamp(), verdict, garmentIds: ids, reasons: [], origin: 'swipe', facts: factsOf(ids, w), ...o })
  it('blames the styling, not the garments, unless one is named', async () => { await fb(['t2', 'b3', 's1'], 'dislike'); let L = learn(await wardrobe()); expect(L.pairs.get('b3|t2')!).toBeLessThan(-0.7); expect(L.garments.get('t2')!).toBeGreaterThan(-0.1); await fb(['t2', 'b1', 's1'], 'dislike', { dislikedGarmentId: 't2' }); L = learn(await wardrobe()); expect(L.garments.get('t2')!).toBeLessThan(-1) })
  it('changes what gets suggested, and stops when the feedback is removed', async () => {
    const rate = (x: Wardrobe) => { let n = 0; for (let seed = 1; seed <= 30; seed++) n += +suggest(x, { count: 1, seed, mode: 'safe' }).outfits[0].ids.includes('t4'); return n }; const before = rate(w)
    for (let i = 0; i < 4; i++) await fb(['t4', 'b1', 's2'], 'dislike', { dislikedGarmentId: 't4' }); expect(rate(await wardrobe())).toBeLessThan(Math.max(1, before)); await db.feedback.clear(); expect(rate(await wardrobe())).toBe(before)
  })
  it('gives worn and well rated outfits more weight than liked ones', async () => { await fb(['t1', 'b1'], 'love'); const liked = learn(await wardrobe()).pairs.get('b1|t1')!; await db.feedback.clear(); await recordWear(['t1', 'b1'], undefined, { rating: 5 }); expect(learn(await wardrobe()).pairs.get('b1|t1')!).toBeGreaterThan(liked) })
})
describe('reading requests', () => {
  it('understands English', () => { const p = parseRequest('I have a university presentation tomorrow. It will be 16 degrees and I want to look elegant, feminine and professional without looking overdressed. Use my black trousers.', w); expect(p.request).toMatchObject({ occasion: 'presentation', temp: 16, femininity: 1, locked: ['b1'] }); expect(p.day).toBe(1); expect(p.request.formality).toBeLessThan(3.5) })
  it('understands Spanish', () => { const p = parseRequest('Dame cinco outfits cómodos para caminar 15,000 pasos sin falda ni vestido', w); expect(p.request.count).toBe(5); expect(p.request.steps).toBe(15000); expect(p.request.excludeSubs).toEqual(expect.arrayContaining(['sub-skirt', 'sub-dress'])) })
  it('reads exclusions, counts and time spans', () => { expect(parseRequest('Make this outfit more feminine without adding a skirt or a dress.', w).request.excludeSubs).toEqual(expect.arrayContaining(['sub-skirt', 'sub-dress'])); expect(parseRequest("Use a statement piece I haven't worn in three months.", w).request.statementUnwornDays).toBe(90); const p = parseRequest('Show me ten different ways to style this blazer.', w); expect(p.request).toMatchObject({ count: 10, locked: ['o1'] }) })
  it('every outfit it answers with exists', () => { for (const q of ['What should I wear tomorrow?', '¿Qué me pongo hoy?', 'Which of my clothes match this blazer?', 'Which garments should I consider donating?']) { const a = answer(q, w); for (const i of [...(a.outfits ?? []).flat(), ...(a.garmentIds ?? [])]) expect(w.garment.has(i)).toBe(true) } })
  it('asks before changing anything', async () => { const n = await db.collections.count(); const a = answer('Create a collection "Night" with black trousers', w); expect(a.pending?.kind).toBe('create_collection'); expect(await db.collections.count()).toBe(n) })
  it('answers composition with real numbers', () => { const a = answer('What percentage of my wardrobe consists of basics?', w); expect(a.text.find((x) => x.vars?.role === '~Core basics')?.vars).toMatchObject({ n: 5, p: 33 }) })
})
it('new garments join the pool at once', async () => { const id = await createGarment({ name: 'Grey tee', subcategoryId: 'sub-tshirt', categoryId: 'cat-tops', primaryColor: '#808285' }); w = await wardrobe(); expect(suggest(w, { locked: [id], count: 1 }).outfits[0].ids).toContain(id) })
