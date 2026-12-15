import type { Filter, Garment } from '@/db/types'
import { familyOf } from './color'
import { daysBetween, isoDate } from './id'
import type { Wardrobe } from './wardrobe'

/** Every filled group is one test. join decides AND / OR between groups; exclusions always apply. */
export function matches(g: Garment, f: Filter, w: Wardrobe, today = isoDate()): boolean {
  if (f.ids && !f.ids.includes(g.id)) return false
  const labels = w.labelsOf(g.id)
  if (f.labelsNone?.some((l) => labels.has(l))) return false
  if (f.statuses?.length ? !f.statuses.includes(g.status) : g.status === 'archived' && !f.ids) return false
  const tests: boolean[] = []; const any = <T,>(a: T[] | undefined, v: T | undefined) => { if (a?.length) tests.push(v !== undefined && a.includes(v)) }
  if (f.q?.trim()) { const hay = w.haystack(g); tests.push(f.q.toLowerCase().trim().split(/\s+/).every((t) => hay.includes(t))) }
  if (f.labelsAll?.length) tests.push(f.labelsAll.every((l) => labels.has(l)))
  if (f.labelsAny?.length) tests.push(f.labelsAny.some((l) => labels.has(l)))
  any(f.categories, g.categoryId); any(f.subcategories, g.subcategoryId); any(f.roles, g.roleId); any(f.locations, g.locationId); any(f.brands, g.brand); any(f.sizes, g.size)
  if (f.colors?.length) tests.push([g.primaryColor, ...(g.secondaryColors ?? [])].some((c) => c && f.colors!.includes(familyOf(c)!)))
  if (f.seasons?.length) tests.push(f.seasons.some((s) => g.seasons?.includes(s)))
  if (f.occasions?.length) tests.push(f.occasions.some((s) => g.occasions?.includes(s)))
  if (f.collections?.length) tests.push(f.collections.some((c) => w.collectionGarments(c).has(g.id)))
  if (f.priceMin != null || f.priceMax != null || f.currency) tests.push(g.price != null && (!f.currency || g.currency === f.currency) && g.price >= (f.priceMin ?? 0) && g.price <= (f.priceMax ?? Infinity))
  if (f.noPrice) tests.push(g.price == null)
  if (f.tempMin != null || f.tempMax != null) { const [a, b] = w.tempRange(g); tests.push(a <= (f.tempMin ?? f.tempMax!) && b >= (f.tempMax ?? f.tempMin!)) } // the garment must cover the whole requested range
  const wears = w.wears(g.id)
  if (f.wearsMin != null || f.wearsMax != null) tests.push(wears >= (f.wearsMin ?? 0) && wears <= (f.wearsMax ?? Infinity))
  if (f.unwornDays) { const l = w.lastWorn(g.id); tests.push(!l || daysBetween(l, today) >= f.unwornDays) }
  if (f.favorite) tests.push(!!g.favorite)
  if (f.unconfirmed) tests.push(!!g.unconfirmed?.length)
  for (const c of f.custom ?? []) {
    const v = w.customValue(c.fieldId, g.id); const s = Array.isArray(v) ? v.map(String) : [String(v ?? '')]
    tests.push(v === undefined ? false : c.op === 'is' ? s.some((x) => x.toLowerCase() === c.value.toLowerCase()) : c.op === 'contains' ? s.some((x) => x.toLowerCase().includes(c.value.toLowerCase())) : typeof v === 'number' ? (c.op === 'gte' ? v >= Number(c.value) : v <= Number(c.value)) : c.op === 'gte' ? s[0] >= c.value : s[0] <= c.value)
  }
  return !tests.length || (f.join === 'any' ? tests.some(Boolean) : tests.every(Boolean))
}
export const countActive = (f: Filter) => Object.entries(f).filter(([k, v]) => !['join', 'q', 'ids'].includes(k) && v !== undefined && v !== false && v !== '' && !(Array.isArray(v) && !v.length)).length
export const encodeFilter = (f: Filter) => encodeURIComponent(JSON.stringify(f))
export const decodeFilter = (s: string | null): Filter => { try { const v = JSON.parse(decodeURIComponent(s ?? '') || '{}'); return v && typeof v === 'object' ? v : {} } catch { try { return JSON.parse(s ?? '{}') } catch { return {} } } }
export const closetLink = (f: Filter) => `/closet?f=${encodeFilter(f)}`
