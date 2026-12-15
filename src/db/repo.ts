import { db } from './db'
import type * as T from './types'
import { isoDate, stamp, uid, uniq } from '@/lib/id'

export const DEFAULT_SETTINGS: T.Settings = {
  language: typeof navigator !== 'undefined' && navigator.language?.startsWith('es') ? 'es' : 'en', currency: 'MXN', units: 'c', backendUrl: '', localOnly: true, personalPhotoConsent: false, preferLocal: true,
  keepFullOriginals: true, exploration: 0.4, chatHistory: true, googleClientId: '', supabaseUrl: '', supabaseKey: '', rates: {},
  homeSections: ['today', 'alternatives', 'planned', 'recent', 'inspiration', 'forgotten', 'ideas', 'composition', 'shopping'].map((id) => ({ id })),
}
export const DEFAULT_STYLE: T.StyleProfile = { aesthetics: [], dislikedAesthetics: [], activities: [], colors: [], avoidedColors: [], sliders: {}, coldTolerance: 0 }
export const DEFAULT_COLOR: T.ColorProfile = { best: [], acceptable: [], less: [], neutrals: [], weight: 0.5 }
export async function patchKV<V extends object>(key: string, patch: Partial<V>, defaults: V) {
  await db.transaction('rw', db.kv, async () => { const cur = (await db.kv.get(key))?.value; await db.kv.put({ key, value: { ...defaults, ...cur, ...patch } }) })
}
export const patchSettings = (p: Partial<T.Settings>) => patchKV('settings', p, DEFAULT_SETTINGS)
export const patchStyle = (p: Partial<T.StyleProfile>) => patchKV('style', p, DEFAULT_STYLE)
export const patchColor = (p: Partial<T.ColorProfile>) => patchKV('color', p, DEFAULT_COLOR)

// ---------- blobs
export async function putBlob(b: Blob): Promise<string> { const id = uid(); const data = await b.arrayBuffer(); await db.blobs.put({ id, type: b.type || 'application/octet-stream', data, size: data.byteLength }); return id }
export async function getBlob(id?: string): Promise<Blob | undefined> { if (!id) return; const r = await db.blobs.get(id); return r && new Blob([r.data], { type: r.type }) }

// ---------- garments
export async function createGarment(g: Partial<T.Garment> & { name: string }, labelIds: string[] = []): Promise<string> {
  const row: T.Garment = { status: 'available', roleId: 'role-unclassified', ...g, ...stamp() }
  await db.transaction('rw', [db.garments, db.labelLinks], async () => { await db.garments.add(row); await setLabels('garment', row.id, labelIds) })
  return row.id
}
export const updateGarment = (id: string, p: Partial<T.Garment>) => db.garments.update(id, { ...p, updatedAt: Date.now() })
export async function bulkUpdate(ids: string[], p: Partial<T.Garment>) { await db.transaction('rw', db.garments, async () => { for (const id of ids) await db.garments.update(id, { ...p, updatedAt: Date.now() }) }) }
export async function duplicateGarment(id: string, suffix: string): Promise<string> {
  return db.transaction('rw', [db.garments, db.garmentImages, db.blobs, db.labelLinks, db.customFieldValues], async () => {
    const g = (await db.garments.get(id))!; const nid = uid(); const map = new Map<string, string>(); const n = Date.now()
    const copyBlob = async (b: string) => { if (map.has(b)) return map.get(b)!; const r = await db.blobs.get(b); const k = uid(); if (r) await db.blobs.add({ ...r, id: k }); map.set(b, k); return k }
    const imgs = await db.garmentImages.where({ garmentId: id }).toArray(); const imgMap = new Map(imgs.map((i) => [i.id, uid()]))
    for (const i of imgs) await db.garmentImages.add({ ...i, id: imgMap.get(i.id)!, garmentId: nid, sourceImageId: i.sourceImageId && imgMap.get(i.sourceImageId), blobId: await copyBlob(i.blobId), viewId: await copyBlob(i.viewId), thumbId: await copyBlob(i.thumbId) })
    await db.garments.add({ ...g, id: nid, name: `${g.name} ${suffix}`, createdAt: n, updatedAt: n, priorWears: 0, preferredImageId: g.preferredImageId && imgMap.get(g.preferredImageId) })
    for (const l of await db.labelLinks.where({ targetId: id }).toArray()) await db.labelLinks.add({ ...l, id: uid(), targetId: nid })
    for (const v of await db.customFieldValues.where({ garmentId: id }).toArray()) await db.customFieldValues.add({ ...v, id: uid(), garmentId: nid })
    return nid
  })
}

// ---------- labels
export async function setLabels(target: T.LabelLink['target'], targetId: string, labelIds: string[]) {
  await db.transaction('rw', db.labelLinks, async () => {
    const cur = await db.labelLinks.where({ targetId }).toArray(); const want = new Set(labelIds)
    await db.labelLinks.bulkDelete(cur.filter((l) => !want.has(l.labelId)).map((l) => l.id))
    const have = new Set(cur.map((l) => l.labelId))
    await db.labelLinks.bulkAdd(uniq(labelIds).filter((l) => !have.has(l)).map((labelId) => ({ id: uid(), labelId, target, targetId })))
  })
}
export async function bulkLabel(ids: string[], labelId: string, on: boolean) {
  await db.transaction('rw', db.labelLinks, async () => {
    for (const targetId of ids) { const cur = await db.labelLinks.where('[labelId+targetId]').equals([labelId, targetId]).toArray(); if (on && !cur.length) await db.labelLinks.add({ id: uid(), labelId, target: 'garment', targetId }); if (!on) await db.labelLinks.bulkDelete(cur.map((c) => c.id)) }
  })
}
export async function setCustomValue(fieldId: string, garmentId: string, value: T.CustomFieldValue['value'] | undefined) {
  await db.transaction('rw', db.customFieldValues, async () => {
    const cur = await db.customFieldValues.where('[fieldId+garmentId]').equals([fieldId, garmentId]).first()
    const empty = value === undefined || value === '' || (Array.isArray(value) && !value.length)
    if (empty) { if (cur) await db.customFieldValues.delete(cur.id) } else await db.customFieldValues.put({ id: cur?.id ?? uid(), fieldId, garmentId, value: value! })
  })
}

// ---------- outfits & wear
export async function saveOutfit(o: Partial<T.Outfit> & { name: string }, items: { garmentId: string; canvas?: T.CanvasItem }[], id?: string): Promise<string> {
  return db.transaction('rw', [db.outfits, db.outfitItems, db.garments, db.garmentImages, db.subcategories], async () => {
    const prev = id ? await db.outfits.get(id) : undefined
    const row: T.Outfit = { source: 'manual', ...prev, ...o, ...(prev ? { id: prev.id, createdAt: prev.createdAt, updatedAt: Date.now() } : stamp()) }
    await db.outfits.put(row)
    const old = await db.outfitItems.where({ outfitId: row.id }).toArray()
    await db.outfitItems.bulkDelete(old.map((x) => x.id))
    for (const it of items) {
      const g = await db.garments.get(it.garmentId); const kept = old.find((x) => x.garmentId === it.garmentId)?.snapshot
      const img = g && (g.preferredImageId ? await db.garmentImages.get(g.preferredImageId) : await db.garmentImages.where({ garmentId: g.id }).first())
      const sub = g?.subcategoryId ? await db.subcategories.get(g.subcategoryId) : undefined
      await db.outfitItems.add({ id: uid(), outfitId: row.id, garmentId: it.garmentId, canvas: it.canvas, snapshot: g ? { name: g.name, color: g.primaryColor, thumbId: img?.thumbId, slot: sub?.slot } : kept ?? { name: '—' } })
    }
    return row.id
  })
}
export async function recordWear(garmentIds: string[], date = isoDate(), extra: Partial<T.WearEvent> = {}): Promise<string> {
  return db.transaction('rw', [db.wearEvents, db.garments], async () => {
    const gs = await db.garments.bulkGet(garmentIds)
    const row: T.WearEvent = { ...stamp(), date, garmentIds, snapshot: gs.map((g) => g?.name ?? '—'), ...extra }
    await db.wearEvents.add(row); return row.id
  })
}

// ---------- recoverable deletion. Blobs stay until the bin is emptied.
export async function removeRows(label: string, ids: Record<string, string[]>): Promise<string> {
  const names = Object.keys(ids).filter((k) => ids[k].length)
  const id = uid()
  await db.transaction('rw', [...names.map((n) => db.table(n)), db.trash], async () => {
    const rows: Record<string, any[]> = {}
    for (const n of names) { rows[n] = (await db.table(n).bulkGet(ids[n])).filter(Boolean); await db.table(n).bulkDelete(ids[n]) }
    await db.trash.add({ id, createdAt: Date.now(), label, rows })
  })
  return id
}
export async function restoreTrash(id: string) {
  const t = await db.trash.get(id); if (!t) return
  await db.transaction('rw', [...Object.keys(t.rows).map((n) => db.table(n)), db.trash], async () => { for (const [n, r] of Object.entries(t.rows)) await db.table(n).bulkPut(r); await db.trash.delete(id) })
}
const keys = async (t: string, where: Record<string, string>) => (await db.table(t).where(where).primaryKeys()) as string[]
export async function deleteGarments(ids: string[], label: string) {
  const acc: Record<string, string[]> = { garments: ids, garmentImages: [], labelLinks: [], customFieldValues: [], collectionItems: [], maintenance: [] }
  for (const id of ids) {
    acc.garmentImages.push(...(await keys('garmentImages', { garmentId: id }))); acc.labelLinks.push(...(await keys('labelLinks', { targetId: id })))
    acc.customFieldValues.push(...(await keys('customFieldValues', { garmentId: id }))); acc.collectionItems.push(...(await keys('collectionItems', { garmentId: id }))); acc.maintenance.push(...(await keys('maintenance', { garmentId: id })))
  }
  return removeRows(label, acc) // outfits and wear history keep their own snapshots
}
export const deleteOutfit = async (id: string, label: string) => removeRows(label, { outfits: [id], outfitItems: await keys('outfitItems', { outfitId: id }), labelLinks: await keys('labelLinks', { targetId: id }) })
export const deleteLabel = async (id: string, label: string) => removeRows(label, { labels: [id], labelLinks: await keys('labelLinks', { labelId: id }) })
export const deleteInspiration = async (id: string, label: string) => removeRows(label, { inspiration: [id], analyses: await keys('analyses', { imageId: id }), labelLinks: await keys('labelLinks', { targetId: id }) })
export const deleteCollection = async (id: string, label: string) => removeRows(label, { collections: [id], collectionItems: await keys('collectionItems', { collectionId: id }) })
export const deleteField = async (id: string, label: string) => removeRows(label, { customFields: [id], customFieldValues: await keys('customFieldValues', { fieldId: id }) })
export const deleteTrip = async (id: string, label: string) => removeRows(label, { trips: [id], packing: await keys('packing', { tripId: id }) })

/** Drops blobs nothing points at any more. Called after emptying the bin. */
export async function collectGarbage(): Promise<number> {
  return db.transaction('rw', db.tables, async () => {
    const all = new Set((await db.blobs.toCollection().primaryKeys()) as string[])
    const walk = (v: unknown) => { if (typeof v === 'string') all.delete(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object' && !(v instanceof ArrayBuffer)) Object.values(v).forEach(walk) }
    for (const t of db.tables) if (t.name !== 'blobs') await t.each(walk)
    await db.blobs.bulkDelete([...all]); return all.size
  })
}
export async function emptyTrash(olderThan = Infinity) {
  const cut = olderThan === Infinity ? Infinity : Date.now() - olderThan
  const gone = await db.trash.filter((t) => t.createdAt < cut).primaryKeys()
  if (gone.length) { await db.trash.bulkDelete(gone); await collectGarbage() }
}
