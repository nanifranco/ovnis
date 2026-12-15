import type { DayWeather, Garment, Trip } from '@/db/types'
import { addDays, daysBetween } from './id'
import { suggest, weatherRequest, comboKey, type Reason } from './engine'
import type { Wardrobe } from './wardrobe'
export const tripDates = (s: string, e: string) => Array.from({ length: Math.min(60, Math.max(1, daysBetween(s, e) + 1)) }, (_, i) => addDays(s, i))
const LIMIT = { personal: 9, carry_on: 16, checked: 28 }
/** Plans day by day. Pieces already packed are strongly preferred, so the list stays short. */
export function planTrip(w: Wardrobe, t: Pick<Trip, 'start' | 'end' | 'activities' | 'luggage' | 'laundry' | 'walking' | 'formality' | 'weather'>, seed = 1): { days: Trip['days']; packed: string[]; missing: Reason[]; limit: number } {
  const dates = tripDates(t.start, t.end), packed = new Set<string>(), used = new Map<string, number>(), past: string[][] = [], days: Trip['days'] = []; let missing: Reason[] = []
  const max = (g: Garment) => { const s = w.slot(g); return s === 'top' || s === 'fullbody' ? (t.laundry ? 3 : 2) : s === 'bottom' ? 4 : 99 }
  dates.forEach((date, i) => {
    const wx: DayWeather | undefined = t.weather.find((x) => x.date === date) ?? t.weather[0]; const travel = dates.length > 1 && (i === 0 || i === dates.length - 1); const act = travel ? 'travel' : t.activities[i % Math.max(1, t.activities.length)]
    const worn = [...used].filter(([id, n]) => { const g = w.garment.get(id); return g && n >= max(g) }).map((x) => x[0]); const full = packed.size >= LIMIT[t.luggage]
    const run = (only: boolean, k: number) => suggest(w, { ...weatherRequest(wx), date, occasion: act, formality: act === 'travel' ? 2 : t.formality, steps: t.walking === 'high' ? 15000 : t.walking === 'medium' ? 9000 : undefined, excludeIds: [...worn, ...(only ? w.usable().filter((g) => !packed.has(g.id)).map((g) => g.id) : [])], preferIds: [...packed], avoidCombos: past, count: k, seed: seed + i, mode: 'safe' })
    let r = full ? run(true, 2) : run(false, 2); if (!r.outfits.length) r = run(false, 2); if (!i) missing = r.missing
    const ids = r.outfits[0]?.ids ?? [], alt = r.outfits.find((o) => o.signature !== comboKey(ids))?.ids ?? []; ids.forEach((g) => { packed.add(g); used.set(g, (used.get(g) ?? 0) + 1) }); if (ids.length) past.push(ids); days.push({ date, garmentIds: ids, alternativeIds: alt, kind: travel ? 'travel' : 'day' })
  })
  if (t.weather.some((x) => x.rain >= 40)) { const r = w.usable().find((g) => g.subcategoryId === 'sub-rainwear' || g.subcategoryId === 'sub-trench'); r ? packed.add(r.id) : missing.push({ key: 'Rain is possible and you have no rainwear available.' }) }
  return { days, packed: [...packed], missing, limit: LIMIT[t.luggage] }
}
