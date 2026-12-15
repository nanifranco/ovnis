import { strFromU8, strToU8, unzip, zip, type Zippable } from 'fflate'
import { z } from 'zod'
import { BACKUP_FORMAT, OLD_BACKUP_FORMAT } from '@/config/app'
import { db, SCHEMA_VERSION } from './db'

const manifest = z.object({ format: z.enum([BACKUP_FORMAT, OLD_BACKUP_FORMAT]), schema: z.number().int().positive(), createdAt: z.string(), counts: z.record(z.string(), z.number()) })
export type BackupInfo = z.infer<typeof manifest>
const SECRET_SETTINGS = ['supabaseKey'] as const
const pz = (d: Zippable) => new Promise<Uint8Array>((ok, no) => zip(d, { level: 1 }, (e, r) => (e ? no(e) : ok(r))))
const puz = (d: Uint8Array) => new Promise<Record<string, Uint8Array>>((ok, no) => unzip(d, (e, r) => (e ? no(new Error('This file is not a readable ZIP backup.')) : ok(r))))

export async function makeBackup(): Promise<Blob> {
  const files: Zippable = {}; const counts: Record<string, number> = {}
  await db.transaction('r', db.tables, async () => {
    for (const t of db.tables) {
      if (t.name === 'blobs') { const idx: any[] = []; await t.each((b: any) => { files[`blobs/${b.id}`] = [new Uint8Array(b.data), { level: 0 }]; idx.push({ id: b.id, type: b.type, size: b.size }) }); files['blobs.json'] = strToU8(JSON.stringify(idx)); counts.blobs = idx.length; continue }
      let rows = await t.toArray()
      if (t.name === 'kv') rows = rows.map((r: any) => (r.key === 'settings' ? { ...r, value: Object.fromEntries(Object.entries(r.value).filter(([k]) => !SECRET_SETTINGS.includes(k as any))) } : r)).filter((r: any) => r.key !== 'secrets')
      counts[t.name] = rows.length; files[`data/${t.name}.json`] = strToU8(JSON.stringify(rows))
    }
  })
  files['manifest.json'] = strToU8(JSON.stringify({ format: BACKUP_FORMAT, schema: SCHEMA_VERSION, createdAt: new Date().toISOString(), counts } satisfies BackupInfo))
  return new Blob([(await pz(files)) as BlobPart], { type: 'application/zip' })
}

export interface ParsedBackup { info: BackupInfo; tables: Record<string, any[]> }
export async function readBackup(file: Blob): Promise<ParsedBackup> {
  const files = await puz(new Uint8Array(await file.arrayBuffer()))
  if (!files['manifest.json']) throw new Error('This ZIP is not a wardrobe backup: it has no manifest.')
  const parsed = manifest.safeParse(JSON.parse(strFromU8(files['manifest.json'])))
  if (!parsed.success) throw new Error('This ZIP is not a wardrobe backup: its manifest is not valid.')
  if (parsed.data.schema > SCHEMA_VERSION) throw new Error('This backup comes from a newer version of the app. Update the app, then restore it.')
  const tables: Record<string, any[]> = {}
  for (const t of db.tables) {
    if (t.name === 'blobs') continue
    const f = files[`data/${t.name}.json`]; if (!f) { tables[t.name] = []; continue }
    const rows = JSON.parse(strFromU8(f)); const key = t.schema.primKey.name
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r[key] !== 'string')) throw new Error(`The backup is damaged: "${t.name}" has invalid rows.`)
    if (rows.length !== parsed.data.counts[t.name]) throw new Error(`The backup is incomplete: "${t.name}" should have ${parsed.data.counts[t.name]} rows and has ${rows.length}.`)
    tables[t.name] = rows
  }
  const idx: { id: string; type: string; size: number }[] = files['blobs.json'] ? JSON.parse(strFromU8(files['blobs.json'])) : []
  tables.blobs = idx.map((b) => { const d = files[`blobs/${b.id}`]; if (!d || d.byteLength !== b.size) throw new Error('The backup is incomplete: an image is missing or cut short.'); return { ...b, data: d.slice().buffer } })
  const have = new Set(idx.map((b) => b.id))
  for (const i of tables.garmentImages) if (!have.has(i.blobId)) throw new Error('The backup is incomplete: a garment photo is missing.')
  return { info: parsed.data, tables }
}
/** Replaces everything in one transaction: if any write fails the current wardrobe is untouched. */
export async function restoreBackup(b: ParsedBackup) {
  await db.transaction('rw', db.tables, async () => {
    const secrets = await db.kv.get('secrets')
    for (const t of db.tables) { await t.clear(); await t.bulkAdd(b.tables[t.name] ?? []) }
    if (secrets) await db.kv.put(secrets)
  })
}
export async function wipeAll() { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }) }

const cell = (v: unknown) => { let s = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v); if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }
export const toCSV = (rows: Record<string, unknown>[]) => { const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]; return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') }
export async function exportMetadata(): Promise<string> { const out: Record<string, unknown> = {}; for (const t of db.tables) if (!['blobs', 'kv', 'trash'].includes(t.name)) out[t.name] = await t.toArray(); return JSON.stringify({ exportedAt: new Date().toISOString(), schema: SCHEMA_VERSION, ...out }, null, 2) }
export async function exportCSV(): Promise<string> {
  const [gs, cats, subs, roles, locs, labels, links, wears, fields, values] = await Promise.all([db.garments.toArray(), db.categories.toArray(), db.subcategories.toArray(), db.roles.toArray(), db.locations.toArray(), db.labels.toArray(), db.labelLinks.toArray(), db.wearEvents.toArray(), db.customFields.toArray(), db.customFieldValues.toArray()])
  const n = (a: { id: string; name: string }[], id?: string) => a.find((x) => x.id === id)?.name
  return toCSV(gs.map(({ categoryId, subcategoryId, roleId, locationId, preferredImageId, phash, secondaryRoleIds, unconfirmed, ...g }) => {
    const w = wears.filter((e) => e.garmentIds.includes(g.id))
    return { ...g, category: n(cats, categoryId), subcategory: n(subs, subcategoryId), role: n(roles, roleId), location: n(locs, locationId), labels: links.filter((l) => l.targetId === g.id).map((l) => n(labels, l.labelId)), timesWorn: w.length + (g.priorWears ?? 0), lastWorn: w.map((e) => e.date).sort().at(-1), createdAt: new Date(g.createdAt).toISOString(), updatedAt: new Date(g.updatedAt).toISOString(), ...Object.fromEntries(values.filter((v) => v.garmentId === g.id).map((v) => [n(fields, v.fieldId) ?? v.fieldId, v.value])) }
  }))
}
export function download(data: Blob | string, name: string, type = 'application/octet-stream') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}
