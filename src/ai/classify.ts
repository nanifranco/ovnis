import { db } from '@/db/db'
import { getBlob, updateGarment } from '@/db/repo'
import type { Garment } from '@/db/types'
import { toDataURL } from '@/lib/image'
import type { Wardrobe } from '@/lib/wardrobe'
import { AIError, run } from './client'
import { classification, type Health } from './schemas'
/** Asks the vision model about one photo. Only fills empty fields, marks them unconfirmed, and never touches brand, price or size. */
export async function classifyGarment(w: Wardrobe, g: Garment, h?: Health): Promise<number> {
  if (w.t.settings.localOnly) throw new AIError('local_only'); if (!w.t.settings.backendUrl) throw new AIError('no_backend'); if (!h?.capabilities.classify) throw new AIError(h ? 'unsupported' : 'server')
  const i = w.cutout(g), b = await getBlob(i?.viewId); if (!b) throw new AIError('server')
  const past = (await db.corrections.orderBy('id').reverse().limit(40).toArray()).sort((a, b) => b.createdAt - a.createdAt).slice(0, 20).map(({ field, suggested, corrected }) => ({ field, suggested, corrected }))
  const r = await run('classify', '/v1/classify', classification, { image: await toDataURL(b, 900), language: w.t.settings.language, types: w.t.subcategories.map((s) => ({ id: s.id, name: s.name })), roles: w.t.roles.filter((x) => x.key !== 'unclassified').map((x) => ({ id: x.id, name: x.name, description: x.description })), labels: w.t.labels.map((l) => l.name), corrections: past }, { h, images: 1, targetId: g.id })
  const patch: Record<string, unknown> = {}, un: string[] = [...(g.unconfirmed ?? [])]
  const put = (k: keyof Garment, v: unknown, c: number) => { if (v == null || c < 0.35 || (Array.isArray(v) && !v.length)) return; const cur = g[k]; if (cur != null && cur !== '' && !(Array.isArray(cur) && !cur.length) && !(k === 'roleId' && cur === 'role-unclassified')) return; patch[k] = v; un.push(k) }
  const { name, roleReason, labels: _l, combinations, uncertain: _u, subcategoryId, roleId, ...rest } = r
  if (subcategoryId?.value && w.subcategory.has(subcategoryId.value)) { put('subcategoryId', subcategoryId.value, subcategoryId.confidence); if (patch.subcategoryId) patch.categoryId = w.subcategory.get(subcategoryId.value)!.categoryId }
  if (roleId?.value && w.role.has(roleId.value)) put('roleId', roleId.value, roleId.confidence); for (const [k, v] of Object.entries(rest)) if (v && typeof v === 'object' && 'value' in v) put(k as keyof Garment, v.value, v.confidence)
  if (name && /^(Prenda nueva|New piece)$/.test(g.name)) { patch.name = name.charAt(0).toUpperCase() + name.slice(1); un.push('name') }
  const hint = [roleReason, combinations].filter(Boolean).join(' '); await updateGarment(g.id, { ...patch, unconfirmed: [...new Set(un)], ...(hint ? { potentialCombos: hint } : {}) }); return Object.keys(patch).filter((k) => k !== 'categoryId').length
}
