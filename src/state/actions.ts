import { useEffect } from 'react'
import { db } from '@/db/db'
import { recordWear, saveOutfit } from '@/db/repo'
import type { DayWeather, OutfitFeedback, Verdict } from '@/db/types'
import { checkHealth, AIError } from '@/ai/client'
import { factsOf } from '@/lib/learning'
import { isoDate, stamp } from '@/lib/id'
import { CDMX, forecast } from '@/lib/weather'
import type { Wardrobe } from '@/lib/wardrobe'
import type { Suggestion } from '@/lib/engine'
import { t, tr } from '@/i18n'
import { toast, useApp } from './app'
import { useW } from './data'

export const outfitName = (w: Wardrobe, ids: string[]) => { const gs = ids.map((i) => w.garment.get(i)).filter(Boolean); const st = gs.find((g) => w.roleKey(g!) === 'statement') ?? gs.find((g) => ['fullbody', 'outer', 'top'].includes(w.slot(g!))) ?? gs[0]; const b = gs.find((g) => g !== st && ['bottom', 'shoes'].includes(w.slot(g!))); return st && b ? t('{a} with {b}', { a: st.name, b: b.name }) : st?.name ?? t('Outfit') }
export async function saveSuggestion(w: Wardrobe, ids: string[], s?: Suggestion, extra: object = {}) { return saveOutfit({ name: outfitName(w, ids), source: 'engine', explanation: s?.reasons.map(tr), ...extra }, ids.map((garmentId) => ({ garmentId }))) }
export async function wear(ids: string[], date = isoDate(), outfitId?: string) { const id = await recordWear(ids, date, { outfitId }); toast(t('Recorded as worn'), { action: { label: t('Undo'), run: () => void db.wearEvents.delete(id) } }); return id }
/** Puts a combination in line to be worn, or takes it out. Saves it first when it only existed as a suggestion. */
export async function setWant(w: Wardrobe, ids: string[], want: boolean, outfitId?: string, quiet = false) {
  const key = [...ids].sort().join('|'); let id = outfitId ?? w.t.outfits.find((o) => w.itemsOf(o.id).map((i) => i.garmentId).sort().join('|') === key)?.id; if (!id) { if (!want) return; id = await saveSuggestion(w, ids) }
  await db.outfits.update(id, { want }); if (!want) await db.events.where({ outfitId: id }).filter((e) => !e.worn).delete(); if (!quiet) toast(t(want ? 'It is in your Planner, ready to wear' : 'Out of the list to wear')); return id
}
export async function feedback(w: Wardrobe, ids: string[], verdict: Verdict, o: Partial<OutfitFeedback> = {}) { const row: OutfitFeedback = { ...stamp(), verdict, garmentIds: ids, reasons: [], origin: 'studio', facts: factsOf(ids, w), ...o }; await db.feedback.add(row); return row.id }

let loading = false, lastTry = 0
export async function loadWeather(force = false) { const f = useApp.getState().forecast; if (loading || (!force && ((f && Date.now() - f.fetchedAt < 18e5) || Date.now() - lastTry < 3e4))) return; loading = true; lastTry = Date.now(); try { useApp.setState({ forecast: await forecast(CDMX), weatherError: false }) } catch { useApp.setState({ weatherError: true }) } loading = false }
export function useWeather(): { days: DayWeather[]; today?: DayWeather } {
  // Always Mexico City, checked again every half hour and whenever the app comes back to the screen.
  const w = useW(), f = useApp((s) => s.forecast), m = w.t.settings.manualWeather, d = isoDate()
  useEffect(() => { const go = () => { if (document.visibilityState === 'visible') void loadWeather() }; go(); const id = setInterval(go, 6e4); document.addEventListener('visibilitychange', go); return () => { clearInterval(id); document.removeEventListener('visibilitychange', go) } }, [])
  const days = f?.days ?? [], manual = m && m.date === d ? m : undefined, there = f?.now.at.slice(0, 10) ?? d; return { days: manual ? [manual, ...days.filter((x) => x.date !== d)] : days, today: manual ?? days.find((x) => x.date === there) }
}
export async function refreshHealth() { try { useApp.setState({ health: await checkHealth(), healthError: undefined }) } catch (e) { useApp.setState({ health: undefined, healthError: e instanceof AIError ? e.code : 'server' }) } }
export function useHealth() { const s = useW().t.settings, h = useApp((x) => x.health); useEffect(() => { if (s.backendUrl && !s.localOnly) { if (!h) void refreshHealth() } else useApp.setState({ health: undefined }) }, [s.backendUrl, s.localOnly]); return s.localOnly ? undefined : h } // eslint-disable-line
export const aiMessage = (e: unknown): string => { const c = e instanceof AIError ? e.code : 'server'; const M: Record<string, string> = { local_only: 'Local-only mode is on, so nothing was sent.', no_backend: 'This needs your AI backend. Set it up in Settings.', quota: 'The free allowance for today is used up. It continues by itself tomorrow.', limit: 'This would go over your monthly limit, so it was not sent.', consent: 'Personal photos need your consent first.', offline: 'You are offline. This runs when you reconnect.', auth: 'The backend rejected the access code.', unsupported: 'Your backend has no provider for this yet.', bad_response: 'The provider answered in an unexpected format. Nothing was saved.', server: 'The backend could not complete this.' }; return t(M[c]) + (c === 'server' && (e as Error)?.message && (e as Error).message !== 'server' ? ` (${(e as Error).message})` : '') }
