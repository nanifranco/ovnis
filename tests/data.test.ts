import { strToU8, unzipSync, zipSync } from 'fflate'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { exportCSV, makeBackup, readBackup, restoreBackup, toCSV, wipeAll } from '@/db/backup'
import { bulkLabel, bulkUpdate, collectGarbage, deleteGarments, duplicateGarment, emptyTrash, getBlob, patchSettings, putBlob, recordWear, restoreTrash, saveOutfit, setCustomValue, setLabels, updateGarment } from '@/db/repo'
import { matches } from '@/lib/filters'
import { composition, money, percentages, roleComposition, spending, unwornFor, utilization } from '@/lib/analytics'
import { buildCapsule, evaluate, gaps, similar } from '@/lib/shopping'
import { planTrip } from '@/lib/packing'
import { addDays, isoDate, stamp } from '@/lib/id'
import { familyOf, harmony } from '@/lib/color'
import { parseICS } from '@/lib/calendar'
import { fill, wardrobe } from './fixtures'
import type { Wardrobe } from '@/lib/wardrobe'
let w: Wardrobe; beforeEach(async () => { w = await fill() })
const photo = async (id: string) => { const b = await putBlob(new Blob([new Uint8Array([1, 2, 3, id.charCodeAt(1)])], { type: 'image/png' })); const row = { ...stamp(), garmentId: id, kind: 'original' as const, blobId: b, viewId: b, thumbId: b, width: 1, height: 1, source: 'camera' as const, sort: 1 }; await db.garmentImages.add(row); await updateGarment(id, { preferredImageId: row.id }); return b }
const label = async (id: string) => db.labels.add({ ...stamp(), id, name: id, color: '#000', sort: 1 })
const find = (f: object) => w.t.garments.filter((g) => matches(g, f, w)).map((g) => g.id).sort()
describe('database', () => {
  it('survives closing and reopening, photos included', async () => { const b = await photo('t1'); db.close(); await db.open(); expect((await db.garments.get('t1'))?.name).toBe('White tee'); expect((await getBlob(b))?.size).toBe(4) })
  it('deletes to the bin and brings everything back', async () => { await photo('t1'); await label('L'); await setLabels('garment', 't1', ['L']); const id = await deleteGarments(['t1'], 'x'); expect(await db.garments.get('t1')).toBeUndefined(); expect(await db.garmentImages.count()).toBe(0); await restoreTrash(id); expect(await db.garments.get('t1')).toBeTruthy(); expect(await db.garmentImages.count()).toBe(1); expect((await wardrobe()).labelsOf('t1').has('L')).toBe(true) })
  it('keeps photos of binned garments until the bin is emptied', async () => { const b = await photo('t1'); await deleteGarments(['t1'], 'x'); expect(await collectGarbage()).toBe(0); expect(await getBlob(b)).toBeTruthy(); await emptyTrash(); expect(await getBlob(b)).toBeUndefined() })
  it('keeps the history of outfits whose garments are gone', async () => { const o = await saveOutfit({ name: 'A' }, [{ garmentId: 't1' }, { garmentId: 'b1' }]); await recordWear(['t1', 'b1']); await deleteGarments(['t1'], 'x'); w = await wardrobe(); expect(w.itemsOf(o).map((i) => i.snapshot.name)).toContain('White tee'); expect(w.t.wearEvents[0].snapshot).toContain('White tee') })
  it('duplicates with its own photos', async () => { await photo('t1'); const id = await duplicateGarment('t1', '(copy)'); const im = await db.garmentImages.where({ garmentId: id }).toArray(); expect(im).toHaveLength(1); expect((await db.garments.get(id))!.preferredImageId).toBe(im[0].id); await deleteGarments(['t1'], 'x'); await emptyTrash(); expect(await getBlob(im[0].blobId)).toBeTruthy() })
  it('bulk edits are applied to all', async () => { await label('L'); await bulkLabel(['t1', 'b1'], 'L', true); await bulkLabel(['t1', 'b1'], 'L', true); await bulkUpdate(['t1', 'b1'], { status: 'laundry' }); expect(await db.labelLinks.count()).toBe(2); expect((await db.garments.where({ status: 'laundry' }).count())).toBe(2) })
})
describe('filters', () => {
  it('combines AND, OR, NOT, location, temperature and status', async () => {
    for (const l of ['Office', 'Tailor', 'Fun']) await label(l); await setLabels('garment', 'b1', ['Office']); await setLabels('garment', 'o1', ['Office', 'Tailor']); await setLabels('garment', 't3', ['Office', 'Fun']); await db.locations.add({ ...stamp(), id: 'mx', name: 'Mexico', sort: 1 }); await bulkUpdate(['b1', 'o1', 't3'], { locationId: 'mx' }); w = await wardrobe()
    expect(find({ labelsAll: ['Office'], labelsNone: ['Tailor'], colors: ['navy', 'black'], locations: ['mx'], statuses: ['available'], tempMin: 12, tempMax: 22 })).toEqual(['b1']); expect(find({ labelsAny: ['Fun', 'Tailor'] })).toEqual(['o1', 't3']); expect(find({ labelsAll: ['Office', 'Fun'] })).toEqual(['t3']); expect(find({ join: 'any', colors: ['red'], labelsAll: ['Fun'] })).toEqual(['t3', 't4'])
  })
  it('hides archived pieces unless asked', async () => { await updateGarment('t1', { status: 'archived' }); w = await wardrobe(); expect(find({})).not.toContain('t1'); expect(find({ statuses: ['archived'] })).toEqual(['t1']) })
  it('filters by price without treating unknown as zero', () => expect(find({ priceMax: 1000, currency: 'MXN' })).toEqual(['b1', 't1']))
  it('filters by custom fields', async () => { await db.customFields.add({ ...stamp(), id: 'h', name: 'Heel', type: 'number', sort: 1 }); await setCustomValue('h', 's3', 8); await setCustomValue('h', 's2', 2); w = await wardrobe(); expect(find({ custom: [{ fieldId: 'h', op: 'gte', value: '5' }] })).toEqual(['s3']) })
  it('searches in both languages', () => { expect(find({ q: 'negro pantalones' })).toEqual(['b1']); expect(find({ q: 'black trousers' })).toEqual(['b1']) })
})
describe('analytics', () => {
  it('percentages always add up to 100', () => { for (const a of [[1, 1, 1], [5, 3, 3, 2], [1], [7, 7, 7, 7, 7, 7]]) expect(percentages(a).reduce((x, y) => x + y)).toBe(100); expect(percentages([0, 0])).toEqual([0, 0]) })
  it('counts each garment in one role', () => { const r = roleComposition(w, w.active()); expect(r.reduce((a, x) => a + x.count, 0)).toBe(15); expect(r.reduce((a, x) => a + x.pct, 0)).toBe(100) })
  it('compares with the target', async () => { await db.roles.update('role-statement', { target: 30 }); w = await wardrobe(); expect(roleComposition(w, w.active()).find((r) => r.key === 'role-statement')).toMatchObject({ state: 'under', target: 30 }) })
  it('never mixes currencies or invents prices', () => { const m = money(w, w.active(), 'MXN', {}); expect(m).toMatchObject({ total: 2400, priced: 3, missing: 11 }); expect(m.other).toEqual([['KRW', 60000]]); expect(money(w, w.active(), 'MXN', { KRW: 0.013 }).total).toBeCloseTo(3180) })
  it('cost per wear: unknown, not worn yet, or price / wears', async () => { expect(w.costPerWear(w.garment.get('t3')!)).toBeUndefined(); expect(w.costPerWear(w.garment.get('t1')!)).toBeNull(); await recordWear(['t1']); await recordWear(['t1']); w = await wardrobe(); expect(w.costPerWear(w.garment.get('t1')!)).toBe(150) })
  it('utilisation is distinct worn over eligible', async () => { await recordWear(['t1', 'b1']); await recordWear(['t1'], addDays(isoDate(), -50)); w = await wardrobe(); const u = utilization(w, w.active(), { filter: {}, from: addDays(isoDate(), -30), to: isoDate() }); expect(u.eligible).toBe(14); expect(u.worn.sort()).toEqual(['b1', 't1']) })
  it('unworn windows and spending', async () => { await recordWear(['t1'], addDays(isoDate(), -40)); await updateGarment('b1', { purchaseDate: '2026-03-04' }); w = await wardrobe(); expect(unwornFor(w, [w.garment.get('t1')!], 30)).toHaveLength(1); expect(unwornFor(w, [w.garment.get('t1')!], 60)).toHaveLength(0); expect(spending(w.active(), 'MXN', {}, 'month').rows).toEqual([{ key: '2026-03', total: 900, ids: ['b1'] }]) })
  it('composition by colour skips pieces without one', () => expect(composition(w, w.active(), (g) => familyOf(g.primaryColor), (k) => k).reduce((a, x) => a + x.count, 0)).toBe(15))
})
describe('shopping, capsules and trips', () => {
  it('spots a duplicate purchase and shows real combinations', () => { const e = evaluate(w, { name: 'Another navy blazer', subcategoryId: 'sub-blazer', categoryId: 'cat-outerwear', primaryColor: '#1C2642', pattern: 'solid' }); expect(e.verdict).toMatch(/redundant|Reconsider/); expect(e.similar[0].g.id).toBe('o1'); for (const x of e.examples) for (const i of x) expect(i === 'candidate' || w.garment.has(i)).toBe(true) })
  it('does not estimate cost per wear without data', () => { const x = { name: 'Coat', subcategoryId: 'sub-coat', categoryId: 'cat-outerwear', price: 3000 }; expect(evaluate(w, x).costPerWear).toBeUndefined(); expect(evaluate(w, { ...x, expectedWearsPerMonth: 5 }).costPerWear?.basis).toBe('yours') })
  it('gap ideas are not things already owned', () => { for (const g of gaps(w).gaps) expect(similar(w, g.garment, undefined, 0.75)).toHaveLength(0) })
  it('capsules respect size, required and excluded', () => { const c = buildCapsule(w, { size: 8, required: ['t4'], excluded: ['b1'] }); expect(c).toHaveLength(8); expect(c).toContain('t4'); expect(c).not.toContain('b1'); expect(new Set(c).size).toBe(8) })
  it('plans every day of a trip with owned clothes and reuses them', () => { const p = planTrip(w, { start: '2026-12-20', end: '2026-12-24', activities: ['everyday'], luggage: 'carry_on', laundry: false, walking: 'medium', formality: 3, weather: [{ date: '2026-12-20', tMax: 12, tMin: 4, rain: 10, wind: 0, source: 'manual' }] }); expect(p.days).toHaveLength(5); expect(p.days.every((d) => d.garmentIds.length > 1 && d.garmentIds.every((g) => w.garment.has(g)))).toBe(true); expect(p.packed.length).toBeLessThan(p.days.reduce((a, d) => a + d.garmentIds.length, 0)) })
})
describe('backup', () => {
  it('round-trips every table and photo', async () => { const b = await photo('t1'); await recordWear(['t1']); await patchSettings({ supabaseKey: 'abc', currency: 'KRW' }); await db.kv.put({ key: 'secrets', value: { backendToken: 'never-export-me' } }); const file = await makeBackup(); expect(Buffer.from(await file.arrayBuffer()).includes('never-export-me')).toBe(false); await wipeAll(); const p = await readBackup(file); await restoreBackup(p); expect(await db.garments.count()).toBe(15); expect(new Uint8Array((await db.blobs.get(b))!.data)).toEqual(new Uint8Array([1, 2, 3, 49])); const s = (await db.kv.get('settings'))!.value; expect(s.currency).toBe('KRW'); expect(s.supabaseKey).toBeUndefined() })
  it('rejects damaged, foreign and newer files without touching the closet', async () => {
    await photo('t1'); const ok = unzipSync(new Uint8Array(await (await makeBackup()).arrayBuffer())); const z = (f: typeof ok) => new Blob([zipSync(f) as BlobPart]); const blob = Object.keys(ok).find((k) => k.startsWith('blobs/'))!
    await expect(readBackup(new Blob(['nope']))).rejects.toThrow(/ZIP/); await expect(readBackup(z({ a: strToU8('x') }))).rejects.toThrow(/manifest/); const { [blob]: _, ...cut } = ok; await expect(readBackup(z(cut))).rejects.toThrow(/incomplete/); await expect(readBackup(z({ ...ok, 'data/garments.json': strToU8('[]') }))).rejects.toThrow(/incomplete/); const m = JSON.parse(new TextDecoder().decode(ok['manifest.json'])); await expect(readBackup(z({ ...ok, 'manifest.json': strToU8(JSON.stringify({ ...m, schema: 99 })) }))).rejects.toThrow(/newer/); expect(await db.garments.count()).toBe(15)
  })
  it('opens backups made under the earlier name', async () => { const f = unzipSync(new Uint8Array(await (await makeBackup()).arrayBuffer())); const m = JSON.parse(new TextDecoder().decode(f['manifest.json'])); expect(m.format).toBe('ovnis-backup'); const old = await readBackup(new Blob([zipSync({ ...f, 'manifest.json': strToU8(JSON.stringify({ ...m, format: 'atelier-backup' })) }) as BlobPart])); expect(old.tables.garments).toHaveLength(15) })
  it('a failed restore leaves the current closet as it was', async () => { const p = await readBackup(await makeBackup()); p.tables.garments = [p.tables.garments[0], p.tables.garments[0]]; await expect(restoreBackup(p)).rejects.toThrow(); expect(await db.garments.count()).toBe(15) })
  it('CSV escapes formulas and quotes', async () => { expect(toCSV([{ a: '=1+1', b: 'x "y", z' }])).toBe(`a,b\n'=1+1,"x ""y"", z"`); expect((await exportCSV()).split('\n')).toHaveLength(16) })
})
it('reads calendar files', () => expect(parseICS('BEGIN:VEVENT\r\nUID:1\r\nDTSTART;VALUE=DATE:20261220\r\nSUMMARY:Cena\\, familia\r\nEND:VEVENT')).toMatchObject([{ date: '2026-12-20', title: 'Cena, familia', externalId: 'ics:1' }]))
it('names colours and judges pairs', () => { expect(familyOf('#1B2540')).toBe('navy'); expect(familyOf('#542E37')).toBe('burgundy'); expect(harmony('#121212', '#F7F7F5').score).toBeGreaterThan(harmony('#E8C53A', '#D9708F').score) })
