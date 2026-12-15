import type { Filter, Garment, WearEvent } from '@/db/types'
import { familyOf, isNeutral } from './color'
import { daysBetween, isoDate } from './id'
import { matches } from './filters'
import type { Wardrobe } from './wardrobe'

export interface Slice { key: string; label: string; count: number; pct: number; ids: string[]; value?: number; wears?: number; color?: string }
export interface Scope { filter: Filter; from?: string; to?: string }
export const inRange = (d: string | undefined, s: Scope) => !!d && (!s.from || d >= s.from) && (!s.to || d <= s.to)
/** Largest-remainder rounding, so percentages shown together always add up to 100. */
export function percentages(n: number[]): number[] { const t = n.reduce((a, b) => a + b, 0); if (!t) return n.map(() => 0); const raw = n.map((x) => (x / t) * 100), out = raw.map(Math.floor); let left = 100 - out.reduce((a, b) => a + b, 0); raw.map((x, i) => [x - out[i], i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) out[i]++ }); return out }
export function scoped(w: Wardrobe, s: Scope, archived = false): Garment[] { return w.t.garments.filter((g) => matches(g, { ...s.filter, statuses: s.filter.statuses?.length ? s.filter.statuses : archived ? ['archived'] : undefined }, w)) }
const price = (g: Garment, cur: string, rates: Record<string, number>): number | undefined => (g.price == null ? undefined : (g.currency ?? cur) === cur ? g.price : rates[g.currency!] ? g.price * rates[g.currency!] : undefined)

export type Basis = 'count' | 'value' | 'wears'
export function composition(w: Wardrobe, gs: Garment[], by: (g: Garment) => string | undefined, label: (k: string) => string, basis: Basis = 'count', cur = 'MXN', rates: Record<string, number> = {}): Slice[] {
  const m = new Map<string, Slice>()
  for (const g of gs) { const k = by(g); if (!k) continue; const s = m.get(k) ?? { key: k, label: label(k), count: 0, pct: 0, ids: [], value: 0, wears: 0 }; s.count++; s.ids.push(g.id); s.value! += price(g, cur, rates) ?? 0; s.wears! += w.wears(g.id); m.set(k, s) }
  const l = [...m.values()]; const v = l.map((s) => (basis === 'count' ? s.count : basis === 'value' ? s.value! : s.wears!)); percentages(v).forEach((p, i) => (l[i].pct = p)); return l.sort((a, b) => b.pct - a.pct || b.count - a.count)
}
export interface RoleRow extends Slice { target?: number; gap?: number; state?: 'over' | 'under' | 'near' }
export function roleComposition(w: Wardrobe, gs: Garment[], basis: Basis = 'count', cur = 'MXN', rates = {}): RoleRow[] {
  const rows = composition(w, gs, (g) => (g.roleId && w.role.has(g.roleId) ? g.roleId : 'role-unclassified'), (k) => w.role.get(k)?.name ?? 'Unclassified', basis, cur, rates) as RoleRow[]
  for (const r of w.t.roles) if (!rows.some((x) => x.key === r.id) && r.target) rows.push({ key: r.id, label: r.name, count: 0, pct: 0, ids: [], value: 0, wears: 0 })
  for (const r of rows) { const t = w.role.get(r.key)?.target; if (t != null) { r.target = t; r.gap = r.pct - t; r.state = r.gap > 5 ? 'over' : r.gap < -5 ? 'under' : 'near' } }
  return rows.sort((a, b) => (w.role.get(a.key)?.sort ?? 99) - (w.role.get(b.key)?.sort ?? 99))
}
export function money(w: Wardrobe, gs: Garment[], cur: string, rates: Record<string, number>) {
  let total = 0, n = 0, unused = 0; const other = new Map<string, number>(); let missing = 0
  for (const g of gs) { if (g.price == null) { missing++; continue } const p = price(g, cur, rates); if (p === undefined) { other.set(g.currency!, (other.get(g.currency!) ?? 0) + g.price); continue } total += p; n++; if (!w.wears(g.id)) unused += p }
  return { total, priced: n, missing, average: n ? total / n : undefined, unused, other: [...other] }
}
export function spending(gs: Garment[], cur: string, rates: Record<string, number>, unit: 'month' | 'year', s?: Scope) {
  const m = new Map<string, { total: number; ids: string[] }>(); let undated = 0
  for (const g of gs) { const p = price(g, cur, rates); if (p === undefined) continue; if (!g.purchaseDate) { undated++; continue } if (s && (s.from || s.to) && !inRange(g.purchaseDate, s)) continue; const k = g.purchaseDate.slice(0, unit === 'month' ? 7 : 4); const x = m.get(k) ?? { total: 0, ids: [] }; x.total += p; x.ids.push(g.id); m.set(k, x) }
  return { rows: [...m].map(([key, v]) => ({ key, ...v })).sort((a, b) => a.key.localeCompare(b.key)), undated }
}
export function utilization(w: Wardrobe, gs: Garment[], s: Scope) { const el = gs.filter((g) => !w.sub(g)?.exclude && g.status !== 'archived'); const worn = new Set(w.t.wearEvents.filter((e) => inRange(e.date, s) || (!s.from && !s.to)).flatMap((e) => e.garmentIds)); const ids = el.filter((g) => worn.has(g.id)).map((g) => g.id); return { pct: el.length ? (ids.length / el.length) * 100 : undefined, worn: ids, eligible: el.length, unworn: el.filter((g) => !worn.has(g.id)).map((g) => g.id) } }
export const unwornFor = (w: Wardrobe, gs: Garment[], days: number, today = isoDate()) => gs.filter((g) => { const l = w.lastWorn(g.id); return l ? daysBetween(l, today) >= days : daysBetween(isoDate(g.createdAt), today) >= days })
export const wearsIn = (w: Wardrobe, id: string, s: Scope) => (s.from || s.to ? w.wearsOf(id).filter((e) => inRange(e.date, s)).length : w.wears(id))
export function colorStats(w: Wardrobe, gs: Garment[], s: Scope) {
  const c = composition(w, gs, (g) => familyOf(g.primaryColor), (k) => k); const withC = gs.filter((g) => g.primaryColor); const neutral = withC.filter((g) => isNeutral(g.primaryColor!)).map((g) => g.id)
  const worn = new Map<string, number>(); for (const g of withC) { const f = familyOf(g.primaryColor)!; worn.set(f, (worn.get(f) ?? 0) + wearsIn(w, g.id, s)) }
  const tot = [...worn.values()].reduce((a, b) => a + b, 0)
  const underused = tot >= 10 ? c.filter((x) => x.count >= 2 && (worn.get(x.key) ?? 0) / tot < (x.pct / 100) * 0.4) : []
  const pal = [...w.t.color.best, ...w.t.color.neutrals, ...w.t.color.acceptable]; const fams = new Set([...pal.map((h) => familyOf(h)!), ...w.t.style.colors]); const aligned = fams.size ? withC.filter((g) => fams.has(familyOf(g.primaryColor)!)).map((g) => g.id) : undefined
  return { slices: c, neutral, colorful: withC.filter((g) => !isNeutral(g.primaryColor!)).map((g) => g.id), worn: [...worn].filter(([, n]) => n).sort((a, b) => b[1] - a[1]), underused, aligned, unknown: gs.length - withC.length, total: withC.length }
}
export function combos(events: WearEvent[], min = 2) { const m = new Map<string, { ids: string[]; n: number }>(); for (const e of events) { const k = [...e.garmentIds].sort().join('|'); const x = m.get(k) ?? { ids: e.garmentIds, n: 0 }; x.n++; m.set(k, x) } return [...m.values()].filter((x) => x.n >= min).sort((a, b) => b.n - a.n) }
/** Year-quarter evolution of what was bought and worn. */
export function evolution(w: Wardrobe) {
  const q = (d: string) => `${d.slice(0, 4)} Q${Math.ceil(Number(d.slice(5, 7)) / 3)}`; const m = new Map<string, { bought: number; worn: number; f: number; n: number; neutral: number; colored: number }>(); const get = (k: string) => { let x = m.get(k); if (!x) m.set(k, (x = { bought: 0, worn: 0, f: 0, n: 0, neutral: 0, colored: 0 })); return x }
  for (const g of w.t.garments) if (g.purchaseDate) get(q(g.purchaseDate)).bought++
  for (const e of w.t.wearEvents) { const x = get(q(e.date)); x.worn++; for (const i of e.garmentIds) { const g = w.garment.get(i); if (!g) continue; x.f += w.formality(g); x.n++; if (g.primaryColor) isNeutral(g.primaryColor) ? x.neutral++ : x.colored++ } }
  return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([key, x]) => ({ key, bought: x.bought, worn: x.worn, formality: x.n ? +(x.f / x.n).toFixed(2) : null, neutral: x.neutral + x.colored ? Math.round((x.neutral / (x.neutral + x.colored)) * 100) : null }))
}
/** Reasons to look again at a garment. Never acts on them. */
export function declutter(w: Wardrobe, sim: (g: Garment) => Garment[], today = isoDate()) {
  return w.active().map((g) => { const r: { key: string; vars?: Record<string, string | number> }[] = []; const l = w.lastWorn(g.id), d = l ? daysBetween(l, today) : undefined, owned = daysBetween(g.purchaseDate ?? isoDate(g.createdAt), today)
    if (d !== undefined && d > 270) r.push({ key: 'Not worn for {n} days', vars: { n: d } }); else if (d === undefined && !w.wears(g.id) && owned > 120) r.push({ key: 'No wear recorded in {n} days of owning it', vars: { n: owned } })
    if (g.status === 'does_not_fit' || /small|large|tight|loose|chic|grande|apretad/i.test(g.currentFit ?? '')) r.push({ key: 'Marked as not fitting well' }); if (g.condition === 'poor' || g.condition === 'worn') r.push({ key: 'In worn condition' }); if (g.rating && g.rating <= 2) r.push({ key: 'You rated it {n} of 5', vars: { n: g.rating } })
    const s = sim(g).filter((x) => w.wears(x.id) > w.wears(g.id)); if (s.length) r.push({ key: 'Very similar to {item}, which you wear more', vars: { item: s[0].name } }); return { g, reasons: r } }).filter((x) => x.reasons.length >= 2 || x.reasons.some((r) => r.key.startsWith('Marked') || r.key.startsWith('Not worn'))).sort((a, b) => b.reasons.length - a.reasons.length)
}
