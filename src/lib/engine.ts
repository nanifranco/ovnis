/**
 * Local outfit engine. Deterministic for a given seed, runs without any network.
 * Hard constraints remove garments; everything else is a weighted, inspectable score.
 */
import type { DayWeather, Garment, LookPiece, SliderKey, Slot, Wearable } from '@/db/types'
import { chroma, deltaE, familyOf, harmony, isNeutral, paletteScore } from './color'
import { clamp, daysBetween, isoDate, rng, uniq } from './id'
import { dressFit, FITS, type Dress, type Time } from './dress'
import { learn, pairKey, type Learned } from './learning'
import type { Wardrobe } from './wardrobe'

export type Mode = 'safe' | 'balanced' | 'explore' | 'surprise'
export interface Request {
  count?: number; mode?: Mode; seed?: number
  dress?: Dress; time?: Time
  occasion?: string; formality?: number; temp?: number; tempMin?: number; tempMax?: number; rain?: boolean; wind?: number
  steps?: number; comfort?: number; femininity?: number; bold?: number
  locked?: string[]; excludeIds?: string[]; requireLabels?: string[]; excludeLabels?: string[]; locationId?: string
  excludeSlots?: Slot[]; excludeSubs?: string[]; requireSlots?: Slot[]; colors?: string[]; season?: string
  boardIds?: string[]; look?: LookPiece[]; statementUnwornDays?: number; preferUnderused?: boolean; preferFavorites?: boolean
  includeUnavailable?: boolean; avoidRecentDays?: number; avoidCombos?: string[][]; accessories?: boolean; date?: string
  onlySubs?: string[]; preferIds?: string[]
}
export interface Part { key: string; score: number; weight: number }
export interface Reason { key: string; vars?: Record<string, string | number> }
export interface Suggestion { ids: string[]; score: number; parts: Part[]; reasons: Reason[]; tips: Reason[]; signature: string }
export interface Result { outfits: Suggestion[]; missing: Reason[]; pool: number }
export const comboKey = (ids: string[]) => [...ids].sort().join('|')

const BASE_W = { color: 1.5, formality: 1.4, weather: 1.6, style: 1, palette: 0.5, learned: 1.3, freshness: 0.6, inspiration: 0.9, balance: 0.9, occasion: 0.8, target: 1, dress: 4 }
type W = typeof BASE_W
const OCC_FORMALITY: Record<string, number> = { everyday: 2.2, university: 2.4, office: 3.4, presentation: 3.7, date: 3.3, dinner: 3.6, evening: 4.2, formal: 4.8, travel: 1.8, sport: 1, home: 1.2, outdoors: 1.5 }
const RAIN_BAD = /suede|silk|gamuza|seda|satin|sat[eé]n/i
/** Outdoor temperature adjusted by how the person says they feel it. */
export const feltTemp = (w: Wardrobe, t: number) => t + (w.t.settings ? w.t.style.coldTolerance * 2 : 0)
const fit = (v: number, [a, b]: [number, number]) => (v >= a && v <= b ? 1 : clamp(1 - Math.min(Math.abs(v - a), Math.abs(v - b)) / 8))
export function sliderFit(g: Wearable, s: Partial<Record<SliderKey, number>>, w: Wardrobe): number | undefined {
  const v: [number, number][] = []; const add = (k: SliderKey, val?: number) => { const p = s[k]; if (p && val !== undefined) v.push([Math.abs(p), 1 - Math.abs(clamp(val, -2, 2) - p) / 4]) }
  add('casualFormal', w.formality(g) - 3); add('masculineFeminine', g.femininity != null ? g.femininity - 3 : undefined); add('understatedBold', g.prominence != null ? g.prominence - 3 : undefined)
  add('minimalMaximal', g.pattern ? (g.pattern === 'solid' ? -1.5 : 1.5) : undefined); add('neutralColorful', g.primaryColor ? (isNeutral(g.primaryColor) ? -2 : clamp(chroma(g.primaryColor) / 20, 0, 2)) : undefined)
  add('relaxedStructured', g.fit ? (/tailored|slim|structured|entallado|estructurado/i.test(g.fit) ? 1.5 : /relaxed|oversized|loose|holgado|amplio/i.test(g.fit) ? -1.5 : 0) : undefined); add('practicalFashion', g.comfort != null ? 3 - g.comfort : undefined)
  const n = v.reduce((a, [k]) => a + k, 0); return n ? v.reduce((a, [k, x]) => a + k * x, 0) / n : undefined
}
export const paletteFit = (hex: string | undefined, w: Wardrobe): number | undefined => {
  if (!hex) return undefined; const c = w.t.color, s = w.t.style, f = familyOf(hex)!; const near = (l: string[]) => l.some((x) => deltaE(x, hex) < 18 || familyOf(x) === f)
  if (near(c.best) || s.colors.includes(f)) return 1; if (near(c.neutrals)) return 0.9; if (near(c.acceptable)) return 0.75; if (near(c.less) || s.avoidedColors.includes(f)) return 0.15
  return c.best.length || s.colors.length ? 0.55 : undefined
}
const mean = (a: (number | undefined)[], d = 0.6) => { const v = a.filter((x): x is number => x !== undefined); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : d }

/** Aggregated taste of the boards that are allowed to influence suggestions. */
export function boardTaste(w: Wardrobe, only?: string[]) {
  const color = new Map<string, number>(), sub = new Map<string, number>(), slotColor = new Map<string, number>(), aes = new Map<string, number>(); let n = 0
  for (const i of w.t.inspiration) {
    const bs = i.boardIds.map((b) => w.board.get(b)).filter((b) => b && (only?.length ? only.includes(b.id) : !b.excluded)); if (i.boardIds.length ? !bs.length : only?.length) continue
    const k = bs.length ? Math.max(...bs.map((b) => b!.influence)) : 0.5; const a = w.analysisOf(i.id); if (!a || !k) continue; n++
    const inc = (m: Map<string, number>, x: string, v: number) => m.set(x, (m.get(x) ?? 0) + v * k)
    const pieces = a.pieces; const cols = pieces.filter((p) => p.color).length ? pieces.filter((p) => p.color).map((p) => [p.color!, 1 / pieces.length] as const) : a.palette.map((p) => [p.hex, p.share] as const)
    for (const [h, s] of cols) inc(color, familyOf(h)!, s); for (const p of pieces) { if (p.subcategoryId) inc(sub, p.subcategoryId, 1); if (p.color) inc(slotColor, p.slot + ':' + familyOf(p.color), 1) } for (const x of a.aesthetics) inc(aes, x.toLowerCase(), 1)
  }
  const norm = (m: Map<string, number>) => { const t = Math.max(...m.values(), 0.0001); for (const [k, v] of m) m.set(k, v / t); return m }
  return { n, color: norm(color), sub: norm(sub), slotColor: norm(slotColor), aes: norm(aes) }
}
type Taste = ReturnType<typeof boardTaste>
const tasteFit = (g: Wearable, t: Taste, w: Wardrobe) => { if (!t.n) return undefined; const f = familyOf(g.primaryColor); const a = (g.aesthetics ?? []).map((x) => t.aes.get(x.toLowerCase()) ?? 0); return clamp((f ? t.color.get(f) ?? 0 : 0.3) * 0.5 + (g.subcategoryId ? t.sub.get(g.subcategoryId) ?? 0 : 0) * 0.35 + (a.length ? Math.max(...a) : 0.2) * 0.15) }

/** How close a garment is to one piece of a reference look. Transparent by design: every term is shown to the person. */
export function pieceMatch(g: Wearable, p: LookPiece, w: Wardrobe, focus: 'all' | 'color' | 'shape' = 'all'): number {
  if (w.slot(g) !== p.slot) return 0
  const shape = p.subcategoryId ? (g.subcategoryId === p.subcategoryId ? 1 : 0.45) : 0.6; const col = p.color && g.primaryColor ? clamp(1 - deltaE(p.color, g.primaryColor) / 60) : 0.5
  return focus === 'color' ? shape * 0.25 + col * 0.75 : focus === 'shape' ? shape * 0.8 + col * 0.2 : shape * 0.5 + col * 0.5
}

export interface Ctx { w: Wardrobe; r: Request; L: Learned; taste: Taste; today: string; temp?: number; weights: W; pair: Map<string, number>; last: Map<string, number | undefined>; get: (id: string) => Garment }
export function context(w: Wardrobe, r: Request, extra: Garment[] = []): Ctx {
  const today = r.date ?? isoDate(); const weights = { ...BASE_W }; const m = r.mode ?? 'balanced'
  if (m === 'safe') { weights.learned = 2; weights.style = 1.5; weights.freshness = 0.2 } if (m === 'explore') { weights.learned = 0.8; weights.freshness = 1.3 } if (m === 'surprise') { weights.learned = 0.3; weights.style = 0.4; weights.freshness = 1.4; weights.balance = 0.5 }
  if (r.boardIds?.length) weights.inspiration = 2.2
  const ex = new Map(extra.map((g) => [g.id, g])); const last = new Map<string, number | undefined>()
  const temp = r.temp ?? (r.tempMin != null && r.tempMax != null ? r.tempMin * 0.35 + r.tempMax * 0.65 : undefined)
  return { w, r, L: learn(w), taste: boardTaste(w, r.boardIds), today, temp: temp == null ? undefined : feltTemp(w, temp), weights, pair: new Map(), last, get: (id) => ex.get(id) ?? w.garment.get(id)! }
}
const pairScore = (c: Ctx, a: Garment, b: Garment): number => {
  const k = a.id < b.id ? a.id + b.id : b.id + a.id; let v = c.pair.get(k); if (v !== undefined) return v
  const col = a.primaryColor && b.primaryColor ? harmony(a.primaryColor, b.primaryColor).score : 0.65
  const f = 1 - Math.max(0, Math.abs(c.w.formality(a) - c.w.formality(b)) - 0.7) / 2.6
  const prints = [a, b].filter((g) => g.pattern && g.pattern !== 'solid').length === 2 ? 0.25 : 0
  v = clamp(col * 0.55 + clamp(f) * 0.45 - prints + clamp(c.L.pairs.get(pairKey(a.id, b.id)) ?? 0, -1, 1) * 0.25); c.pair.set(k, v); return v
}
function lastDays(c: Ctx, id: string) { if (!c.last.has(id)) { const l = c.w.lastWorn(id); c.last.set(id, l ? daysBetween(l, c.today) : undefined) } return c.last.get(id) }
function itemScore(c: Ctx, g: Garment): number {
  const { r, w } = c; let s = 0
  const tr = w.tempRange(g), slot = w.slot(g); if (c.temp != null) s += fit(slot === 'top' && c.temp < 16 ? Math.max(c.temp, 14) : c.temp, tr) * 1.4
  const target = r.formality ?? (r.occasion ? OCC_FORMALITY[r.occasion] : undefined); if (target) s += (1 - Math.abs(w.formality(g) - target) / 4) * 1.2
  if (r.dress || r.time) s += dressFit(w, g, r.dress, r.time) * 4
  s += mean([sliderFit(g, w.t.style.sliders, w), paletteFit(g.primaryColor, w)]) * 0.8 + clamp((c.L.garments.get(g.id) ?? 0) / 2, -1, 1) * c.weights.learned * 0.6
  const d = lastDays(c, g.id); s += (d === undefined ? 0.8 : clamp(d / 30)) * c.weights.freshness * 0.6; if (r.preferUnderused && (d === undefined || d > 60)) s += 1; if (g.favorite) s += r.preferFavorites ? 1 : 0.2
  const t = tasteFit(g, c.taste, w); if (t !== undefined) s += t * c.weights.inspiration * 0.6
  if (r.femininity && g.femininity) s += (g.femininity - 3) * 0.25 * r.femininity; if (r.comfort && g.comfort) s += (g.comfort - 3) * 0.3 * r.comfort; if (r.bold && g.prominence) s += (g.prominence - 3) * 0.25 * r.bold
  if (r.colors?.length) s += g.primaryColor && r.colors.includes(familyOf(g.primaryColor)!) ? 1.2 : 0
  if (r.look) s += Math.max(0, ...r.look.map((p) => pieceMatch(g, p, w))) * 2.5
  if (r.preferIds?.includes(g.id)) s += 1.1
  return s
}
function allowed(c: Ctx, g: Garment): boolean {
  const { r, w } = c; const L = w.labelsOf(g.id), slot = w.slot(g)
  if (r.locked?.includes(g.id)) return true
  if (r.excludeIds?.includes(g.id) || r.excludeSlots?.includes(slot) || (g.subcategoryId && r.excludeSubs?.includes(g.subcategoryId)) || r.excludeLabels?.some((l) => L.has(l))) return false
  if (r.locationId && g.locationId && g.locationId !== r.locationId) return false
  if (r.season && g.seasons?.length && !g.seasons.includes(r.season as never)) return false
  if (c.L.blocked.has(g.id)) return false
  const d = lastDays(c, g.id); if (r.avoidRecentDays && d !== undefined && d < r.avoidRecentDays && ['top', 'bottom', 'fullbody'].includes(slot)) return false
  if (c.temp != null) { const [a, b] = w.tempRange(g); if (c.temp > b + 5 || (slot !== 'top' && c.temp < a - 7)) return false }
  if (r.steps && r.steps > 8000 && slot === 'shoes') { if (g.comfort != null ? g.comfort < 3 : g.subcategoryId === 'sub-heels') return false }
  if (r.rain && (slot === 'shoes' && (g.subcategoryId === 'sub-sandals' || RAIN_BAD.test(`${g.material} ${g.fabric}`)))) return false
  if (r.occasion === 'formal' && w.formality(g) < 2.5) return false
  return true
}
/** Scores a finished set of garments and keeps each term so the interface can show its working. */
export function scoreOutfit(c: Ctx, ids: string[]): { score: number; parts: Part[] } {
  const { w, r } = c, gs = ids.map(c.get).filter(Boolean), core = gs.filter((g) => !['jewelry', 'eyewear', 'other', 'belt'].includes(w.slot(g))), parts: Part[] = []
  const add = (key: keyof W, score: number | undefined) => { if (score !== undefined) parts.push({ key, score: clamp(score), weight: c.weights[key] }) }
  const cols = core.map((g) => g.primaryColor).filter(Boolean) as string[]; if (cols.length > 1) add('color', paletteScore(cols) - (core.filter((g) => g.pattern && g.pattern !== 'solid').length > 1 ? 0.2 : 0))
  const f = core.map((g) => w.formality(g)); if (f.length > 1) add('formality', 1 - Math.max(0, Math.max(...f) - Math.min(...f) - 0.8) / 2.6)
  const target = r.formality ?? (r.occasion ? OCC_FORMALITY[r.occasion] : undefined); if (target && f.length) add('target', 1 - Math.abs(mean(f) - target) / 2.5)
  if ((r.dress || r.time) && core.length) { const v = core.map((g) => dressFit(w, g, r.dress, r.time)); add('dress', mean(v) * 0.65 + Math.min(...v) * 0.35) }
  if (r.occasion) { const tagged = core.filter((g) => g.occasions?.length); if (tagged.length) add('occasion', tagged.filter((g) => g.occasions!.includes(r.occasion!)).length / tagged.length) }
  if (c.temp != null) {
    const layers = core.filter((g) => ['top', 'midlayer', 'outer', 'fullbody'].includes(w.slot(g))), outer = layers.some((g) => w.slot(g) === 'outer'); const warm = Math.min(...layers.map((g) => w.tempRange(g)[0]), 99)
    const cold = c.temp < 8 ? (outer ? (warm <= 2 ? 1 : 0.6) : 0.1) : c.temp < 15 ? (outer ? 1 : layers.length > 1 || warm <= 5 ? 0.75 : 0.3) : c.temp > 25 ? (outer ? 0.2 : 1) : outer && c.temp > 21 ? 0.6 : 1
    add('weather', mean(core.map((g) => (w.slot(g) === 'top' && outer ? 1 : fit(c.temp!, w.tempRange(g))))) * 0.5 + cold * 0.5 - (r.rain && !outer ? 0.1 : 0))
  }
  add('style', mean(core.map((g) => sliderFit(g, w.t.style.sliders, w)), NaN) || undefined); const pf = core.map((g) => paletteFit(g.primaryColor, w)).filter((x) => x !== undefined); if (pf.length) { add('palette', mean(pf)); parts.at(-1)!.weight = w.t.color.weight }
  if (c.L.count) { let v = mean(ids.map((i) => clamp(c.L.garments.get(i) ?? 0, -2, 2) / 4 + 0.5)), p = 0, n = 0; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { p += clamp(c.L.pairs.get(pairKey(ids[i], ids[j])) ?? 0, -2, 2); n++ } v = clamp(v + (n ? p / n : 0) * 0.5 + c.L.bias(gs, w) * 0.35); add('learned', v) }
  const ds = core.map((g) => lastDays(c, g.id)); add('freshness', mean(ds.map((d) => (d === undefined ? 1 : clamp(d / 21)))))
  if (c.taste.n) add('inspiration', mean(core.map((g) => tasteFit(g, c.taste, w))))
  const st = core.filter((g) => w.roleKey(g) === 'statement' || (g.prominence ?? 0) >= 5).length; add('balance', st === 0 ? 0.75 : st === 1 ? 1 : st === 2 ? 0.55 : 0.2)
  const tw = parts.reduce((a, p) => a + p.weight, 0); return { parts, score: tw ? parts.reduce((a, p) => a + p.score * p.weight, 0) / tw : 0 }
}

export function suggest(w: Wardrobe, r: Request = {}, extra: Garment[] = []): Result {
  const c = context(w, r, extra), rand = rng(r.seed ?? 1), count = clamp(r.count ?? 3, 1, 10), mode = r.mode ?? 'balanced'
  const noise = { safe: 0.15, balanced: 0.35, explore: 0.8, surprise: 1.5 }[mode] * (0.5 + (w.t.settings.exploration ?? 0.4))
  const locked = uniq(r.locked ?? []).map(c.get).filter(Boolean); const lockedSlots = new Set(locked.map((g) => w.slot(g)))
  const src = [...w.usable(r.includeUnavailable), ...extra].filter((g) => allowed(c, g) && !lockedSlots.has(w.slot(g)))
  const label = r.requireLabels?.length ? (g: Garment) => r.requireLabels!.some((l) => w.labelsOf(g.id).has(l)) : undefined
  const short: Slot[] = []
  const pool = (s: Slot, n: number) => { let l = src.filter((g) => w.slot(g) === s); if (r.dress && l.length) { const v = new Map(l.map((g) => [g.id, dressFit(w, g, r.dress, r.time)])), ok = l.filter((g) => v.get(g.id)! >= FITS); if (ok.length) l = ok; else if (['top', 'bottom', 'shoes', 'fullbody'].includes(s)) { short.push(s); l = [...l].sort((a, b) => v.get(b.id)! - v.get(a.id)!).slice(0, 3) } else l = [] } if (label) { const m = l.filter(label); if (m.length) l = m } if (r.onlySubs?.length) { const m = l.filter((g) => r.onlySubs!.includes(g.subcategoryId ?? '')); if (m.length) l = m } return l.map((g) => [itemScore(c, g) + rand() * noise, g] as const).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]) }
  const missing: Reason[] = []; const has = (s: Slot) => lockedSlots.has(s)
  let statement: Garment[] = []
  if (r.statementUnwornDays != null) { statement = src.filter((g) => (w.roleKey(g) === 'statement' || (g.prominence ?? 0) >= 4) && (lastDays(c, g.id) ?? 9999) >= r.statementUnwornDays!); if (!statement.length) missing.push({ key: 'No statement piece has gone unworn for {n} days.', vars: { n: r.statementUnwornDays } }) }
  const tops = pool('top', 16), mids = pool('midlayer', 8), bottoms = pool('bottom', 14), bodies = pool('fullbody', 10), shoes = pool('shoes', 10), outers = pool('outer', 10)
  for (const s of statement.slice(0, 6)) { const l = { top: tops, midlayer: mids, bottom: bottoms, fullbody: bodies, shoes, outer: outers }[w.slot(s) as 'top']; if (l && !l.includes(s)) l.push(s) }
  // Bases: a top with a bottom, or a one-piece.
  if (short.includes('fullbody') && bottoms.length && tops.length && !has('fullbody')) bodies.length = 0
  const bases: Garment[][] = []
  if (has('fullbody')) bases.push([]); else {
    const T = has('top') ? [undefined] : tops.length ? tops : has('midlayer') ? [] : mids, B = has('bottom') ? [undefined] : bottoms
    for (const t of T) for (const b of B) bases.push([t, b].filter(Boolean) as Garment[])
    if (!has('top') && !has('bottom') && !r.look?.some((p) => p.slot === 'bottom')) for (const d of bodies) bases.push([d])
    if (!T.length && !has('top') && !bodies.length) missing.push({ key: 'There is no available top that fits this request.' }); if (!B.length && !bodies.length) missing.push({ key: 'There are no available bottoms that fit this request.' })
  }
  for (const s of short) if (s !== 'fullbody' && !has(s)) missing.push({ key: { top: 'None of your tops really suits this style, so these are the closest.', bottom: 'None of your bottoms really suits this style, so these are the closest.', shoes: 'None of your shoes really suits this style, so these are the closest.' }[s as 'top'] })
  if (!shoes.length && !has('shoes')) missing.push({ key: 'There are no available shoes that fit this request, so the outfits go without them.' })
  const wantOuter = !has('outer') && !r.excludeSlots?.includes('outer') && (r.requireSlots?.includes('outer') || (c.temp != null ? c.temp < 16 || (!!r.rain && c.temp < 24) : (r.formality ?? 0) >= 4 || r.dress === 'formal'))
  if (wantOuter && !outers.length) missing.push({ key: 'This calls for outerwear, and none is available.' })
  const quick = (gs: Garment[]) => { let s = 0, n = 0; for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) { s += pairScore(c, gs[i], gs[j]); n++ } return n ? s / n : 0.7 }
  const rank = <T,>(a: T[], f: (x: T) => number, n: number) => a.map((x) => [f(x) + rand() * noise * 0.12, x] as const).sort((p, q) => q[0] - p[0]).slice(0, n).map((x) => x[1])
  const rich = rank(bases, (b) => quick([...locked, ...b]) + mean(b.map((g) => itemScore(c, g)), 0) * 0.12, 90)
  const acc = (['bag', 'belt', 'jewelry', 'scarf', 'eyewear', 'headwear'] as Slot[]).filter((s) => !has(s) && r.accessories !== false).map((s) => [s, pool(s, 6)] as const)
  const cand: { ids: string[]; score: number; parts: Part[] }[] = []
  for (const b of rich) {
    const gs = [...locked, ...b]
    for (const sh of shoes.length && !has('shoes') ? rank(shoes, (s) => quick([...gs, s]) + itemScore(c, s) * 0.08, 2) : [undefined]) {
      const set = sh ? [...gs, sh] : [...gs]
      if (wantOuter && outers.length) { const o = rank(outers, (x) => quick([...set, x]) + itemScore(c, x) * 0.12, 1)[0]; set.push(o) }
      const thin = set.some((g) => w.slot(g) === 'top' && w.tempRange(g)[0] > 8); if (!has('midlayer') && mids.length && !set.some((g) => mids.includes(g)) && c.temp != null && c.temp < 12 && thin) set.push(rank(mids, (x) => quick([...set, x]) + itemScore(c, x) * 0.1, 1)[0])
      let extras = 0
      for (const [s, l] of acc) { if (!l.length || extras > 2) continue; if (s === 'scarf' && !(c.temp != null && c.temp < 10) && !r.requireSlots?.includes('scarf')) continue; if (s === 'eyewear' && !(c.temp != null && c.temp > 20 && !r.rain)) continue; if (s === 'headwear' && mode === 'safe') continue; if (s === 'headwear' && rand() > 0.3) continue; if (s === 'belt' && set.some((g) => w.slot(g) === 'fullbody')) continue; const x = rank(l, (a) => quick([...set, a]) + itemScore(c, a) * 0.1, 1)[0]; if (quick([...set, x]) > 0.55) { set.push(x); extras++ } }
      if (statement.length && !set.some((g) => statement.includes(g))) continue
      const ids = uniq(set.map((g) => g.id)); if (r.avoidCombos?.some((a) => comboKey(a) === comboKey(ids))) continue
      const s = scoreOutfit(c, ids); cand.push({ ids, ...s, score: s.score + (r.look ? lookScore(w, ids.map(c.get), r.look).score * 0.6 : 0) + rand() * noise * 0.05 - (c.L.disliked.has(comboKey(ids)) ? 0.5 : 0) })
    }
  }
  // Pick a varied set: each next outfit is penalised for what it shares with those already chosen.
  const out: typeof cand = []; const used = new Map<string, number>()
  while (out.length < count && cand.length) { let bi = 0, bv = -Infinity; cand.forEach((x, i) => { const free = x.ids.filter((g) => !r.locked?.includes(g)); const rep = free.reduce((a, g) => a + (used.get(g) ?? 0) * (['top', 'bottom', 'fullbody'].includes(w.slot(c.get(g))) ? 0.16 : 0.05), 0); const v = x.score - rep; if (v > bv) { bv = v; bi = i } }); const x = cand.splice(bi, 1)[0]; if (out.some((o) => comboKey(o.ids) === comboKey(x.ids))) continue; out.push(x); x.ids.forEach((g) => used.set(g, (used.get(g) ?? 0) + 1)) }
  return { pool: src.length + locked.length, missing, outfits: out.map((o) => ({ ...o, ...explain(c, o.ids, o.parts), signature: comboKey(o.ids) })) }
}

export function lookScore(w: Wardrobe, gs: Garment[], look: LookPiece[], focus: 'all' | 'color' | 'shape' = 'all') {
  const left = [...gs]; const rows = look.map((p) => { let b: Garment | undefined, s = 0; for (const g of left) { const v = pieceMatch(g, p, w, focus); if (v > s) { s = v; b = g } } if (b) left.splice(left.indexOf(b), 1); return { piece: p, garment: b, score: s } })
  return { rows, score: rows.length ? rows.reduce((a, r) => a + r.score, 0) / rows.length : 0 }
}

function explain(c: Ctx, ids: string[], parts: Part[]): { reasons: Reason[]; tips: Reason[] } {
  const { w, r } = c, gs = ids.map(c.get), core = gs.filter((g) => ['top', 'midlayer', 'bottom', 'fullbody', 'outer', 'shoes'].includes(w.slot(g))), R: Reason[] = [], tips: Reason[] = []
  const col = core.filter((g) => g.primaryColor)
  if (col.length > 1) { const accent = col.filter((g) => !isNeutral(g.primaryColor!)); if (!accent.length) { const f = uniq(col.map((g) => familyOf(g.primaryColor)!)); R.push(f.length === 1 ? { key: 'Tonal: everything stays in {color}.', vars: { color: `~${f[0]}` } } : { key: 'A neutral palette of {colors}.', vars: { colors: f.map((x) => '~' + x).join(', ') } }) } else if (accent.length === 1) R.push({ key: '{item} is the only colour; the rest stays neutral around it.', vars: { item: accent[0].name } }); else { const h = harmony(accent[0].primaryColor!, accent[1].primaryColor!); R.push({ key: h.kind === 'complementary' ? '{a} and {b} sit opposite each other, so they contrast.' : h.kind === 'clash' ? '{a} and {b} are an unusual colour pairing.' : '{a} and {b} are close in colour.', vars: { a: accent[0].name, b: accent[1].name } }) } }
  if (c.temp != null) { const t = Math.round(r.temp ?? ((r.tempMin ?? 0) + (r.tempMax ?? 0)) / 2); const o = core.find((g) => w.slot(g) === 'outer'); const m = core.find((g) => w.slot(g) === 'midlayer'); R.push(o ? { key: 'At {t}°, {item} gives the warmth and comes off indoors.', vars: { t, item: o.name } } : m ? { key: 'At {t}°, {item} works as a light layer.', vars: { t, item: m.name } } : { key: 'Every piece suits {t}° without another layer.', vars: { t } }); if ((parts.find((p) => p.key === 'weather')?.score ?? 1) < 0.6) R.push({ key: 'It is not ideal for this temperature, but it is the closest available.' }) }
  const st = core.find((g) => w.roleKey(g) === 'statement'); if (st) R.push({ key: '{item} leads the outfit; nothing else competes with it.', vars: { item: st.name } })
  const fr = core.map((g) => [g, lastDays(c, g.id)] as const).filter(([, d]) => d === undefined || d > 45).sort((a, b) => (b[1] ?? 1e4) - (a[1] ?? 1e4))[0]
  if (fr && (w.t.wearEvents.length || fr[1] !== undefined)) R.push(fr[1] === undefined ? { key: 'You have not recorded wearing {item} yet.', vars: { item: fr[0].name } } : { key: 'You last wore {item} {n} days ago.', vars: { item: fr[0].name, n: fr[1] } })
  if (c.taste.n) { const b = core.map((g) => [g, tasteFit(g, c.taste, w) ?? 0] as const).sort((a, b) => b[1] - a[1])[0]; if (b && b[1] > 0.5) R.push({ key: '{item} echoes what you save most in your inspiration.', vars: { item: b[0].name } }) }
  if ((parts.find((p) => p.key === 'learned')?.score ?? 0) > 0.62) R.push({ key: 'It is close to outfits you have liked or worn.' })
  const f = core.map((g) => w.formality(g)), spread = Math.max(...f) - Math.min(...f); if (core.length > 1 && spread > 1.6) { const hi = core[f.indexOf(Math.max(...f))], lo = core[f.indexOf(Math.min(...f))]; R.push({ key: '{a} dresses up {b}, which is more casual.', vars: { a: hi.name, b: lo.name } }) }
  const top = gs.find((g) => w.slot(g) === 'top'), bot = gs.find((g) => w.slot(g) === 'bottom'); if (top && bot) tips.push(/tailored|high|alto/i.test(`${bot.waist} ${bot.fit}`) || w.formality(bot) >= 3.3 ? { key: 'Tuck {a} into {b} to mark the waist.', vars: { a: top.name, b: bot.name } } : { key: 'Half-tuck {a} for a more relaxed line.', vars: { a: top.name } })
  if (!gs.some((g) => w.slot(g) === 'jewelry') && w.usable().some((g) => w.slot(g) === 'jewelry')) tips.push({ key: 'One piece of jewellery near the face would finish it.' }); if (r.steps && r.steps > 8000) tips.push({ key: 'Wear socks you know with these shoes: {n} steps is a long day.', vars: { n: r.steps } }); if (r.rain) tips.push({ key: 'Rain is likely: take an umbrella and keep hems above the ankle.' })
  return { reasons: R.slice(0, 5), tips: tips.slice(0, 3) }
}
/** Ranks owned garments that could take the place of one garment in an outfit. */
export function alternatives(w: Wardrobe, ids: string[], replace: string, r: Request = {}, n = 8): string[] {
  const c = context(w, { ...r, locked: [] }); const g = w.garment.get(replace); if (!g) return []; const slot = w.slot(g), rest = ids.filter((i) => i !== replace)
  return w.usable().filter((x) => w.slot(x) === slot && !ids.includes(x.id) && allowed(c, x)).map((x) => [scoreOutfit(c, [...rest, x.id]).score, x.id] as const).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1])
}
/** Best partners for one garment, by slot. */
export function partners(w: Wardrobe, g: Garment, n = 6, extra: Garment[] = []) {
  const c = context(w, {}, extra); const out = new Map<Slot, { id: string; score: number }[]>(); const mine = w.slot(g)
  for (const x of w.usable()) { const s = w.slot(x); if (x.id === g.id || s === mine || (mine === 'fullbody' && ['top', 'bottom'].includes(s)) || (s === 'fullbody' && ['top', 'bottom'].includes(mine))) continue; const l = out.get(s) ?? []; l.push({ id: x.id, score: pairScore(c, g, x) }); out.set(s, l) }
  for (const [k, l] of out) out.set(k, l.sort((a, b) => b.score - a.score).slice(0, n)); return out
}
export const THRESHOLD = 0.68
/** Counts complete looks (top + bottom + shoes, or one-piece + shoes) whose every pair clears the threshold. */
export function countCombos(w: Wardrobe, items: Garment[], must?: string, c = context(w, {}, items)): { count: number; examples: string[][] } {
  const of = (s: Slot) => items.filter((g) => w.slot(g) === s); const T = of('top'), B = of('bottom'), F = of('fullbody'), S = of('shoes')
  const ok = (a: Garment, b: Garment) => pairScore(c, a, b) >= THRESHOLD; let count = 0; const ex: [number, string[]][] = []; const m = must ? items.find((g) => g.id === must) : undefined, ms = m && w.slot(m)
  const layer = ms === 'outer' || ms === 'midlayer'
  const push = (gs: Garment[]) => { if (m && !gs.includes(m)) { if (!layer && !['bag', 'belt', 'jewelry', 'scarf', 'headwear', 'eyewear', 'other'].includes(ms!)) return; if (!gs.every((g) => ok(g, m))) return; gs = [...gs, m] } count++; let s = 0, n = 0; for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) { s += pairScore(c, gs[i], gs[j]); n++ } s /= n || 1; if (ex.length < 12 || s > ex[ex.length - 1][0]) { ex.push([s, gs.map((g) => g.id)]); ex.sort((a, b) => b[0] - a[0]); ex.length = Math.min(ex.length, 12) } }
  const pick = (l: Garment[], s: Slot) => (ms === s ? [m!] : l)
  if (ms !== 'fullbody') for (const t of pick(T, 'top')) for (const b of pick(B, 'bottom')) if (ok(t, b)) for (const s of pick(S, 'shoes')) if (ok(t, s) && ok(b, s)) push([t, b, s])
  if (ms !== 'top' && ms !== 'bottom') for (const f of pick(F, 'fullbody')) for (const s of pick(S, 'shoes')) if (ok(f, s)) push([f, s])
  return { count, examples: ex.map((e) => e[1]) }
}
/** The part of the day that will be lived: 9 to 18 by day, 19 to midnight by night. */
export const hoursRequest = (hs: { at: string; feels: number; rain: number }[], time: Time): Partial<Request> => { const l = hs.filter((h) => { const k = Number(h.at.slice(11, 13)); return time === 'day' ? k >= 9 && k < 19 : k >= 19 }); if (!l.length) return {}; const f = l.map((h) => h.feels); return { temp: Math.round(f.reduce((a, b) => a + b, 0) / f.length), rain: Math.max(...l.map((h) => h.rain)) >= 50 } }
export const weatherRequest = (d?: DayWeather): Partial<Request> => (d ? { tempMin: d.feelsMin ?? d.tMin, tempMax: d.feelsMax ?? d.tMax, rain: d.rain >= 50, wind: d.wind } : {})
