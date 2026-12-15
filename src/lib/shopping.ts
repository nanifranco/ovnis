import type { Garment, LookPiece, Slot, Wearable } from '@/db/types'
import { subId } from '@/db/seed'
import { deltaE, familyOf, FAMILY_HEX, isNeutral } from './color'
import { context, countCombos, lookScore, paletteFit, sliderFit, type Reason } from './engine'
import { hamming } from './imaging'
import { roleComposition } from './analytics'
import { comboKey } from './engine'
import { learn } from './learning'
import type { Wardrobe } from './wardrobe'

/** Tops, bottoms, one-pieces and shoes create new outfits; layers and accessories go over ones that already exist. */
export const isCore = (w: Wardrobe, g: Wearable) => ['top', 'bottom', 'fullbody', 'shoes'].includes(w.slot(g))
export const CANDIDATE = 'candidate'
export const asGarment = (x: Wearable & { id?: string; phash?: string }, id = CANDIDATE): Garment => ({ ...(x as object), name: x.name, id, createdAt: Date.now(), updatedAt: Date.now(), status: 'available' }) as Garment
export interface Similar { g: Garment; score: number; same: string[]; diff: string[] }
export function similar(w: Wardrobe, x: Wearable & { id?: string; phash?: string }, pool = w.active(), min = 0.72): Similar[] {
  return pool.filter((g) => g.id !== x.id && w.slot(g) === w.slot(x) && g.categoryId).map((g) => {
    const same: string[] = [], diff: string[] = []; let s = 0, t = 0
    const cmp = (k: string, v: number | undefined, wt: number) => { if (v === undefined) return; s += v * wt; t += wt; (v > 0.75 ? same : diff).push(k) }
    cmp('type', g.subcategoryId && x.subcategoryId ? +(g.subcategoryId === x.subcategoryId) : undefined, 3); cmp('color', g.primaryColor && x.primaryColor ? Math.max(0, 1 - deltaE(g.primaryColor, x.primaryColor) / 45) : undefined, 3)
    cmp('pattern', g.pattern && x.pattern ? +(g.pattern === x.pattern) : undefined, 1.2); cmp('material', g.material && x.material ? +(g.material.toLowerCase() === x.material.toLowerCase()) : undefined, 1); cmp('fit', g.fit && x.fit ? +(g.fit.toLowerCase() === x.fit.toLowerCase()) : undefined, 1); cmp('formality', Math.max(0, 1 - Math.abs(w.formality(g) - w.formality(x)) / 2), 0.8)
    if (g.phash && x.phash && hamming(g.phash, x.phash) <= 6) { s += 2; t += 2; same.push('photo') }
    return { g, score: t >= 3 ? s / t : 0, same, diff }
  }).filter((r) => r.score >= min).sort((a, b) => b.score - a.score)
}
/** Near-identical items across the whole closet, grouped. */
export function duplicateGroups(w: Wardrobe): { a: Garment; b: Garment; sim: Similar }[] { const out: { a: Garment; b: Garment; sim: Similar }[] = [], seen = new Set<string>(); for (const a of w.active()) for (const s of similar(w, a, undefined, 0.86)) { if (!a.primaryColor || !s.g.primaryColor || deltaE(a.primaryColor, s.g.primaryColor) > 13 || s.diff.includes('pattern')) continue; const k = [a.id, s.g.id].sort().join(); if (!seen.has(k)) { seen.add(k); out.push({ a, b: s.g, sim: s }) } } return out.sort((x, y) => y.sim.score - x.sim.score) }

export type Verdict = 'High priority' | 'Useful addition' | 'Optional' | 'Low priority' | 'Likely redundant' | 'Reconsider purchase'
export interface Evaluation { verdict: Verdict; points: { text: Reason; good: number }[]; similar: Similar[]; combos: number; examples: string[][]; palette?: number; style?: number; looks: { imageId: string; before: number; after: number }[]; costPerWear?: { value: number; wears: number; basis: 'yours' | 'average' }; roleGap?: number; months: number }
const unlockedLooks = (w: Wardrobe, extra: Garment, pieces?: LookPiece[]) => { const base = w.usable(); return w.t.analyses.filter((a) => a.pieces.length >= 2 && w.t.inspiration.some((i) => i.id === a.imageId) && (!pieces || a.pieces === pieces)).map((a) => ({ imageId: a.imageId, before: lookScore(w, base, a.pieces).score, after: lookScore(w, [...base, extra], a.pieces).score, full: lookScore(w, [...base, extra], a.pieces).rows.every((r) => r.score > 0.7) })).filter((x) => x.after > x.before + 0.03) }
export function evaluate(w: Wardrobe, x: Wearable & { expectedWearsPerMonth?: number; id?: string; phash?: string }): Evaluation {
  const g = asGarment(x), base = w.usable(), P: Evaluation['points'] = [], sim = similar(w, { ...x, id: g.id }); const cc = countCombos(w, [...base, g], g.id, context(w, {}, [g]))
  const p = paletteFit(x.primaryColor, w), st = sliderFit(x, w.t.style.sliders, w), looks = unlockedLooks(w, g); const roles = roleComposition(w, w.active()); const role = x.roleId ? roles.find((r) => r.key === x.roleId) : undefined
  const [a, b] = w.tempRange(x); const months = x.seasons?.length ? x.seasons.length * 3 : Math.min(12, Math.max(2, Math.round((b - a) / 3)))
  P.push(sim.length ? { text: { key: sim.length === 1 ? 'You already own something similar: {item}.' : 'You already own {n} similar pieces, starting with {item}.', vars: { n: sim.length, item: sim[0].g.name } }, good: -1 } : { text: { key: 'Nothing similar in your closet.' }, good: 1 })
  P.push({ text: { key: isCore(w, g) ? 'It completes {n} outfits with clothes you own.' : 'It goes over {n} outfits you can already make.', vars: { n: cc.count } }, good: cc.count >= (isCore(w, g) ? 12 : 40) ? 1 : cc.count >= 4 ? 0 : -1 })
  if (p !== undefined) P.push({ text: { key: p > 0.8 ? 'The colour is in your palette.' : p > 0.5 ? 'The colour is acceptable next to your palette.' : 'The colour is outside the palette you defined.' }, good: p > 0.8 ? 1 : p > 0.5 ? 0 : -1 })
  if (st !== undefined) P.push({ text: { key: st > 0.7 ? 'It matches your style sliders.' : 'It moves away from your style sliders.' }, good: st > 0.7 ? 1 : st > 0.5 ? 0 : -1 })
  if (role?.target != null) P.push({ text: { key: role.state === 'under' ? '{role} are below your target, so it closes a gap.' : role.state === 'over' ? '{role} are already above your target.' : '{role} are close to your target.', vars: { role: `~${role.label}` } }, good: role.state === 'under' ? 1 : role.state === 'over' ? -1 : 0 })
  if (looks.length) P.push({ text: { key: 'It brings {n} saved looks closer to what you own.', vars: { n: looks.length } }, good: 1 })
  const brands = (w.t.style.brands ?? '').toLowerCase(); if (x.brand && brands.includes(x.brand.toLowerCase())) P.push({ text: { key: 'It is from one of your favourite brands.' }, good: 0 })
  let cpw: Evaluation['costPerWear']
  if (x.price) { const peers = w.active().filter((k) => k.subcategoryId === x.subcategoryId && w.wearsOf(k.id).length); const monthly = x.expectedWearsPerMonth ?? (peers.length >= 2 ? peers.reduce((s, k) => { const ds = w.wearsOf(k.id).map((e) => Date.parse(e.date)); const span = Math.max(1, (Date.now() - Math.min(...ds)) / (30 * 864e5)); return s + ds.length / span }, 0) / peers.length : undefined); if (monthly) { const wears = Math.max(1, Math.round(monthly * months)); cpw = { value: x.price / wears, wears, basis: x.expectedWearsPerMonth ? 'yours' : 'average' } } }
  const bud = w.t.style.budgetMonthly; if (bud && x.price && (w.t.style.budgetCurrency ?? w.t.settings.currency) === (x.currency ?? w.t.settings.currency)) P.push({ text: { key: x.price <= bud ? 'It fits your monthly budget.' : 'It costs {n} times your monthly budget.', vars: { n: (x.price / bud).toFixed(1) } }, good: x.price <= bud ? 1 : -1 })
  const top = sim[0]?.score ?? 0, net = P.reduce((s, q) => s + q.good, 0)
  const verdict: Verdict = top > 0.88 && sim.length >= 2 ? 'Reconsider purchase' : top > 0.88 ? 'Likely redundant' : net >= 4 ? 'High priority' : net >= 2 ? 'Useful addition' : net >= 0 ? 'Optional' : cc.count < 4 && net <= -2 ? 'Reconsider purchase' : 'Low priority'
  return { verdict, points: P, similar: sim, combos: cc.count, examples: cc.examples, palette: p, style: st, looks, costPerWear: cpw, roleGap: role?.gap, months }
}

type Section = 'Missing basics' | 'Elevated essentials' | 'Statement opportunities' | 'Accessories that complete outfits' | 'Inspiration-driven purchases' | 'Seasonal needs' | 'Low-priority purchases'
interface Idea { sub: string; name: string; role: string; cut: string; material: string; colors: string[]; f: number; rank: 'basic' | 'elevated' | 'statement' | 'accessory' }
const I = (sub: string, name: string, role: string, cut: string, material: string, colors: string[], f: number, rank: Idea['rank']): Idea => ({ sub, name, role, cut, material, colors, f, rank })
/** Kinds of garment the analysis tries out against the real closet. They are hypotheses, never presented as owned. */
const IDEAS: Idea[] = [
  I('tshirt', 'Plain T-shirt', 'core', 'Regular, hip length', 'Heavy cotton jersey', ['white', 'black', 'grey', 'navy'], 1.8, 'basic'), I('shirt', 'Crisp shirt', 'core', 'Straight, slightly long', 'Cotton poplin', ['white', 'blue'], 3.3, 'basic'), I('jeans', 'Straight jeans', 'core', 'High rise, straight leg', 'Rigid denim', ['navy', 'blue', 'black'], 2.2, 'basic'),
  I('trousers', 'Straight trousers', 'core', 'High rise, straight leg', 'Wool blend', ['black', 'navy', 'grey', 'beige'], 3.3, 'basic'), I('knitwear', 'Fine-gauge knit', 'core', 'Close to the body', 'Merino wool', ['black', 'cream', 'grey', 'navy'], 3, 'basic'), I('sneakers', 'Plain leather sneakers', 'core', 'Low profile', 'Leather', ['white', 'black'], 2, 'basic'),
  I('blazer', 'Single-breasted blazer', 'elevated', 'Lightly structured shoulder', 'Wool', ['navy', 'black', 'grey', 'beige'], 4, 'elevated'), I('blouse', 'Fluid blouse', 'elevated', 'Relaxed, can be tucked', 'Silk or viscose', ['cream', 'white', 'burgundy', 'olive'], 3.6, 'elevated'), I('loafers', 'Loafers', 'elevated', 'Slim sole', 'Leather', ['black', 'brown', 'burgundy'], 3.5, 'elevated'), I('tailored', 'Pleated tailored trousers', 'elevated', 'High rise, wide leg', 'Wool', ['grey', 'black', 'beige', 'navy'], 4, 'elevated'), I('trench', 'Trench coat', 'elevated', 'Belted, below the knee', 'Cotton gabardine', ['beige', 'navy'], 3.7, 'elevated'), I('flats', 'Ballet or pointed flats', 'elevated', 'Low vamp', 'Leather', ['black', 'burgundy', 'beige'], 3, 'elevated'), I('skirt', 'Midi skirt', 'elevated', 'Bias or A-line, mid-calf', 'Satin or wool', ['black', 'olive', 'navy', 'brown'], 3.3, 'elevated'), I('dress', 'Simple midi dress', 'elevated', 'Defined waist', 'Crepe', ['black', 'navy', 'burgundy'], 3.6, 'elevated'),
  I('coat', 'Long wool coat', 'elevated', 'Straight, mid-calf', 'Wool', ['black', 'beige', 'grey', 'navy'], 3.8, 'elevated'), I('boots', 'Ankle boots', 'elevated', 'Slim shaft, low heel', 'Leather', ['black', 'brown'], 3, 'elevated'), I('sweater', 'Chunky sweater', 'core', 'Relaxed', 'Wool', ['cream', 'grey', 'navy'], 2.5, 'basic'), I('sandals', 'Minimal sandals', 'complementary', 'Flat, thin straps', 'Leather', ['black', 'brown'], 2.4, 'basic'),
  I('leather', 'Leather jacket', 'statement', 'Cropped, fitted shoulder', 'Leather', ['black', 'brown', 'burgundy'], 2.6, 'statement'), I('blouse', 'Blouse with a strong detail', 'statement', 'Volume at sleeve or neck', 'Silk or cotton', ['cream', 'burgundy', 'green'], 3.6, 'statement'), I('skirt', 'Textured or printed skirt', 'statement', 'Midi', 'Jacquard', ['burgundy', 'olive', 'navy'], 3.4, 'statement'), I('heels', 'Sculptural heels', 'statement', 'Mid heel', 'Leather', ['burgundy', 'black'], 4.2, 'statement'),
  I('handbag', 'Structured handbag', 'complementary', 'Medium, top handle', 'Leather', ['black', 'brown', 'burgundy'], 3.4, 'accessory'), I('beltacc', 'Leather belt', 'complementary', 'Slim, plain buckle', 'Leather', ['black', 'brown'], 3, 'accessory'), I('scarf', 'Wool scarf', 'complementary', 'Long', 'Wool or cashmere', ['grey', 'cream', 'burgundy'], 3, 'accessory'), I('earrings', 'Everyday earrings', 'complementary', 'Small hoops', 'Metal', [], 3.2, 'accessory'),
]
/** More kinds to look for in shops. The analysis of what is missing does not use them. */
const MORE: Idea[] = [
  I('jacket', 'Light jacket', 'functional', 'Straight, hip length', 'Cotton twill', ['beige', 'olive', 'black', 'navy'], 2.2, 'basic'), I('cardigan', 'Buttoned cardigan', 'core', 'Regular', 'Merino wool', ['cream', 'grey', 'burgundy'], 2.7, 'basic'), I('sweatshirt', 'Plain sweatshirt', 'core', 'Relaxed', 'Cotton', ['grey', 'cream', 'navy'], 1.4, 'basic'), I('shorts', 'Tailored shorts', 'core', 'High rise', 'Linen blend', ['beige', 'black', 'navy'], 2, 'basic'),
  I('jumpsuit', 'Plain jumpsuit', 'elevated', 'Defined waist, wide leg', 'Crepe', ['black', 'olive', 'burgundy'], 3.2, 'elevated'), I('backpack', 'Clean-lined backpack', 'functional', 'Medium', 'Nylon or leather', ['black', 'brown'], 1.8, 'accessory'), I('necklace', 'Fine necklace', 'complementary', 'Short', 'Metal', [], 3.2, 'accessory'), I('sunglasses', 'Classic sunglasses', 'complementary', 'Acetate', 'Acetate', ['black', 'brown'], 2.5, 'accessory'),
]
export interface Gap { key: string; section: Section; idea: Idea; color: string; colors: string[]; combos: number; core: boolean; before: number; examples: string[][]; pairsWith: string[]; why: Reason[]; owned: string[]; looks: string[]; priority: 'High' | 'Medium' | 'Low'; garment: Garment }
export function gaps(w: Wardrobe, temps?: { min: number; max: number }): { gaps: Gap[]; avoid: { name: string; n: number; ids: string[] }[]; free: { text: Reason; ids: string[] }[] } {
  const base = w.usable(); const out: Gap[] = []; const roles = roleComposition(w, w.active()); const count = new Map<string, number>(); for (const g of w.active()) if (g.subcategoryId) count.set(g.subcategoryId, (count.get(g.subcategoryId) ?? 0) + 1)
  const before = countCombos(w, base).count; const want = new Map<string, Set<string>>(); for (const a of w.t.analyses) { if (!w.t.inspiration.some((i) => i.id === a.imageId && (!i.boardIds.length || i.boardIds.some((b) => !w.board.get(b)?.excluded)))) continue; for (const r of lookScore(w, base, a.pieces).rows) if (r.score < 0.7 && r.piece.subcategoryId) { const s = want.get(r.piece.subcategoryId) ?? new Set(); s.add(a.imageId); want.set(r.piece.subcategoryId, s) } }
  for (const idea of IDEAS) {
    const sid = subId(idea.sub), sub = w.subcategory.get(sid); if (!sub) continue
    const pal = idea.colors.filter((c) => !w.t.style.avoidedColors.includes(c)); if (idea.colors.length && !pal.length) continue
    const hexes = pal.length ? pal.map((c) => FAMILY_HEX[c]) : [undefined]
    const tried = hexes.map((hex) => { const g = asGarment({ name: idea.name, categoryId: sub.categoryId, subcategoryId: sid, primaryColor: hex, roleId: `role-${idea.role}`, formality: idea.f, pattern: 'solid', material: idea.material, fit: idea.cut }, `idea-${idea.name}-${hex}`); const own = similar(w, g, undefined, 0.75); const cc = countCombos(w, [...base, g], g.id, context(w, {}, [g])); return { hex, g, own, cc, v: (cc.count + 1) * (paletteFit(hex, w) ?? 0.7) * (own.length ? 0.15 : 1) } }).sort((a, b) => b.v - a.v)
    const b = tried[0]; const looks = [...(want.get(sid) ?? [])]; if (b.own.length) continue
    const have = count.get(sid) ?? 0; const role = roles.find((r) => r.key === `role-${idea.role}`); const why: Reason[] = []
    why.push(have ? { key: 'You own {n} of this type, none in this colour.', vars: { n: have } } : { key: 'You own none of this type.' }); if (b.cc.count) why.push({ key: isCore(w, b.g) ? 'It completes {n} outfits with clothes you own.' : 'It goes over {n} outfits you can already make.', vars: { n: b.cc.count } }); if (role?.state === 'under') why.push({ key: '{role} are below your target, so it closes a gap.', vars: { role: `~${role.label}` } }); if (looks.length) why.push({ key: '{n} saved looks use a piece like this.', vars: { n: looks.length } })
    const seasonal = temps && (sub.tempMax < temps.max || sub.tempMin > temps.min) ? false : temps && sub.slot === 'outer' && temps.min < 10
    const off = temps && (sub.tempMax < temps.min || sub.tempMin > temps.max); if (seasonal) why.push({ key: 'The forecast where you are calls for it.' })
    const low = !b.cc.count && !looks.length; const section: Section = low || off ? 'Low-priority purchases' : looks.length >= 2 ? 'Inspiration-driven purchases' : seasonal && !have ? 'Seasonal needs' : idea.rank === 'basic' ? 'Missing basics' : idea.rank === 'elevated' ? 'Elevated essentials' : idea.rank === 'statement' ? 'Statement opportunities' : 'Accessories that complete outfits'
    const pairs = new Map<string, number>(); for (const e of b.cc.examples) for (const i of e) if (i !== b.g.id) pairs.set(i, (pairs.get(i) ?? 0) + 1)
    out.push({ key: `${idea.sub}:${idea.name}`, section, idea, color: b.hex ? familyOf(b.hex)! : '', colors: tried.filter((x) => !x.own.length && x.hex).slice(0, 3).map((x) => familyOf(x.hex!)!), combos: b.cc.count, core: isCore(w, b.g), before, examples: b.cc.examples.slice(0, 4), pairsWith: [...pairs].sort((a, c) => c[1] - a[1]).slice(0, 6).map((x) => x[0]), why, owned: w.active().filter((g) => g.subcategoryId === sid).slice(0, 4).map((g) => g.id), looks, priority: 'Low', garment: b.g })
  }
  const isAcc = (g: Gap) => g.idea.rank === 'accessory', v = (g: Gap) => g.combos * (g.core ? 1 : 0.25) * (1 + g.looks.length * 0.3 + (g.why.length > 2 ? 0.3 : 0)); out.sort((a, b) => v(b) - v(a))
  out.filter((g) => g.section !== 'Low-priority purchases').forEach((g, i) => (g.priority = i < 4 && !isAcc(g) ? 'High' : i < 12 ? 'Medium' : 'Low'))
  const free: { text: Reason; ids: string[] }[] = []; const of = (f: (g: Garment) => boolean) => w.active().filter(f).map((g) => g.id)
  const tail = of((g) => g.status === 'needs_tailoring'), rep = of((g) => g.status === 'needs_repair'), nev = of((g) => !w.wears(g.id) && !w.sub(g)?.exclude)
  if (tail.length) free.push({ text: { key: 'Take these to be tailored before buying anything similar.' }, ids: tail }); if (rep.length) free.push({ text: { key: 'Repairing these puts them back in rotation.' }, ids: rep }); if (nev.length && w.t.wearEvents.length) free.push({ text: { key: 'You have not recorded wearing these. Style one this week.' }, ids: nev.slice(0, 8) })
  const g2 = new Map<string, Garment[]>(); for (const g of w.active()) if (g.subcategoryId && g.primaryColor) { const k = g.subcategoryId + '|' + familyOf(g.primaryColor); g2.set(k, [...(g2.get(k) ?? []), g]) }
  return { gaps: out, free, avoid: [...g2].filter(([, v]) => v.length >= 3).map(([k, v]) => ({ name: k, n: v.length, ids: v.map((g) => g.id) })).sort((a, b) => b.n - a.n) }
}
export interface Match { key: string; name: string; color: string; garment: Garment; because?: Garment; same: 'kind' | 'twin' | 'color' | 'mood' | 'general'; combos: number; core: boolean; example?: string[] }
export interface Want { n?: number; temps?: { min: number; max: number }; slots?: Slot[]; subs?: string[]; colors?: string[] }
/** Garments the person has shown to like: liked or worn outfits, favourites and what is in line to be worn. */
export function liked(w: Wardrobe): Map<string, number> {
  const m = new Map<string, number>(), add = (i: string, v: number) => w.garment.has(i) && m.set(i, (m.get(i) ?? 0) + v)
  for (const [i, v] of learn(w).garments) if (v > 0) add(i, v); for (const g of w.active()) if (g.favorite) add(g.id, 0.8); for (const o of w.t.outfits) if (o.favorite || o.want) for (const i of w.itemsOf(o.id)) add(i.garmentId, 0.4); return m
}
/** Things to look for in shops: first what resembles the clothes that were liked, then general options, so there is always something. Never repeats what is owned. */
export function forYou(w: Wardrobe, q: Want = {}): Match[] {
  const n = q.n ?? 9, narrow = !!(q.slots?.length || q.subs?.length || q.colors?.length), L = [...liked(w)].map(([i, v]) => [w.garment.get(i)!, Math.min(v, 3)] as const).filter(([g]) => !w.sub(g)?.exclude)
  const tot = L.reduce((a, [, v]) => a + v, 0) || 1, base = w.usable(), no = learn(w).disliked, love = new Set(L.map(([g]) => g.id)), fam = new Map<string, number>(); for (const [g, v] of L) { const f = familyOf(g.primaryColor); if (f) fam.set(f, (fam.get(f) ?? 0) + v / tot) } const mood = L.length ? L.reduce((a, [g, v]) => a + w.formality(g) * v, 0) / tot : 3, topFam = Math.max(...fam.values(), 0.001)
  const out: (Match & { v: number; slot: Slot; off: boolean })[] = []
  for (const idea of [...IDEAS, ...MORE]) {
    const sid = subId(idea.sub), sub = w.subcategory.get(sid); if (!sub || (q.slots?.length && !q.slots.includes(sub.slot)) || (q.subs?.length && !q.subs.includes(sid))) continue
    const off = !!q.temps && (sub.tempMin > q.temps.max - 1 || sub.tempMax < q.temps.min); if (off && !narrow) continue
    const own = [...new Set([...idea.colors, ...(idea.rank === 'accessory' ? [] : [...fam].sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]))])], tones = (q.colors?.length ? q.colors : own.length ? own : ['beige']).filter((c) => FAMILY_HEX[c])
    tones.forEach((c, at) => {
      const g = asGarment({ name: idea.name, categoryId: sub.categoryId, subcategoryId: sid, primaryColor: FAMILY_HEX[c], roleId: `role-${idea.role}`, formality: idea.f, pattern: 'solid', material: idea.material, fit: idea.cut }, `pick-${idea.name}-${c}`); if (!narrow && similar(w, g, undefined, 0.75).length) return
      let b: Garment | undefined, bv = 0, same: Match['same'] = 'general'; for (const [x, k] of L) { const kind = x.subcategoryId === sid ? 1 : w.slot(x) === sub.slot ? 0.35 : 0, col = x.primaryColor ? Math.max(0, 1 - deltaE(x.primaryColor, g.primaryColor!) / 50) : 0, v = (kind * 0.5 + col * 0.3 + Math.max(0, 1 - Math.abs(w.formality(x) - idea.f) / 2) * 0.2) * (0.7 + 0.3 * Math.min(1, k)); if (v > bv) { bv = v; b = x; same = kind === 1 ? (col > 0.6 ? 'twin' : 'kind') : col > 0.6 ? 'color' : 'mood' } }
      if (bv < 0.3) { b = undefined; same = 'general' }
      out.push({ key: `${idea.name}:${c}`, name: idea.name, color: c, garment: g, because: b, same, combos: 0, core: isCore(w, g), slot: sub.slot, off, v: bv * 1.6 + ((fam.get(c) ?? 0) / topFam) * 0.8 + Math.max(0, 1 - Math.abs(idea.f - mood) / 2) * 0.6 - at * 0.05 - (off ? 1 : 0) })
    })
  }
  out.sort((a, b) => b.v - a.v); const done: typeof out = [], left = [...out], count = (f: (p: Match & { slot: Slot }) => unknown, x: unknown) => done.filter((d) => f(d) === x).length
  // Each round allows more repetition, until there are enough ideas.
  for (let round = 1; done.length < n && left.length && round < 8; round++) for (let i = 0; i < left.length && done.length < n; i++) {
    const p = left[i]; if (count((d) => d.garment.subcategoryId, p.garment.subcategoryId) >= round || (!q.slots?.length && !q.subs?.length && count((d) => d.slot, p.slot) >= round * 2) || (!q.colors?.length && count((d) => d.color, p.color) >= round * 2)) continue
    const cc = base.length ? countCombos(w, [...base, p.garment], p.garment.id, context(w, {}, [p.garment])) : { count: 0, examples: [] as string[][] }
    if (!cc.count && round === 1 && base.length > 5) continue // an idea that goes with nothing waits for a later round
    const example = cc.examples.filter((e) => !no.has(comboKey(e))).sort((a, b) => b.filter((x) => love.has(x)).length - a.filter((x) => love.has(x)).length)[0]; done.push({ ...p, combos: cc.count, example }); left.splice(i--, 1)
  }
  return done
}

// ---------- capsule
export interface CapsuleRequest { size: number; categories?: string[]; occasion?: string; season?: string; temp?: [number, number]; colors?: string[]; required: string[]; excluded: string[]; boardIds?: string[] }
const QUOTA: [Slot, number][] = [['top', 0.34], ['midlayer', 0.06], ['bottom', 0.2], ['fullbody', 0.08], ['outer', 0.12], ['shoes', 0.12], ['bag', 0.04], ['belt', 0.02], ['scarf', 0.01], ['jewelry', 0.01]]
export function buildCapsule(w: Wardrobe, r: CapsuleRequest): string[] {
  const ok = (g: Garment) => !r.excluded.includes(g.id) && (!r.categories?.length || r.categories.includes(g.categoryId ?? '')) && (!r.season || !g.seasons?.length || g.seasons.includes(r.season as never)) && (!r.occasion || !g.occasions?.length || g.occasions.includes(r.occasion)) && (!r.colors?.length || !g.primaryColor || r.colors.includes(familyOf(g.primaryColor)!)) && (!r.temp || (() => { const [a, b] = w.tempRange(g); return a <= r.temp![1] && b >= r.temp![0] })())
  const chosen = r.required.map((i) => w.garment.get(i)).filter(Boolean) as Garment[]; let pool = w.usable().filter((g) => ok(g) && !r.required.includes(g.id)); const c = context(w, { boardIds: r.boardIds }); const n = Math.min(r.size, pool.length + chosen.length)
  const present = QUOTA.filter(([s]) => pool.some((g) => w.slot(g) === s) || chosen.some((g) => w.slot(g) === s)); const tot = present.reduce((a, q) => a + q[1], 0); const cap = new Map(present.map(([s, q]) => [s, Math.max(1, Math.round((q / tot) * n))]))
  const used = new Map<Slot, number>(); for (const g of chosen) used.set(w.slot(g), (used.get(w.slot(g)) ?? 0) + 1)
  const order: Slot[] = ['bottom', 'top', 'shoes', 'outer', 'fullbody', 'midlayer', 'bag', 'belt', 'scarf', 'jewelry']
  while (chosen.length < n && pool.length) {
    const open = order.filter((s) => (used.get(s) ?? 0) < (cap.get(s) ?? 0) && pool.some((g) => w.slot(g) === s)); const slot = open.sort((a, b) => (used.get(a) ?? 0) / cap.get(a)! - (used.get(b) ?? 0) / cap.get(b)!)[0]
    let best: Garment | undefined, bv = -Infinity; const base = countCombos(w, chosen, undefined, c).count
    for (const g of pool.filter((g) => !slot || w.slot(g) === slot).slice(0, 60)) { const gain = countCombos(w, [...chosen, g], undefined, c).count - base; const dup = similar(w, g, chosen, 0.8).length; const pairs = chosen.filter((x) => w.slot(x) !== w.slot(g) && g.primaryColor && x.primaryColor).length; const compat = chosen.length ? chosen.reduce((s, x) => s + (w.slot(x) !== w.slot(g) && x.primaryColor && g.primaryColor ? (isNeutral(g.primaryColor) || isNeutral(x.primaryColor) ? 1 : 0.4) : 0), 0) / (pairs || 1) : 0.5; const v = gain * 2 + compat * 3 - dup * 4 + (paletteFit(g.primaryColor, w) ?? 0.5) + Math.min(w.wears(g.id), 10) * 0.05 + (g.favorite ? 0.5 : 0); if (v > bv) { bv = v; best = g } }
    if (!best) break; chosen.push(best); pool = pool.filter((g) => g !== best); used.set(w.slot(best), (used.get(w.slot(best)) ?? 0) + 1)
  }
  return chosen.map((g) => g.id)
}
