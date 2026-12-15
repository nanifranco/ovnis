import { useEffect } from 'react'
import { db } from '@/db/db'
import { recordWear, saveOutfit } from '@/db/repo'
import type { CalendarEvent, DayWeather, OutfitFeedback, Verdict } from '@/db/types'
import { checkHealth, AIError } from '@/ai/client'
import { factsOf } from '@/lib/learning'
import { isoDate, stamp } from '@/lib/id'
import { forecast } from '@/lib/weather'
import type { Wardrobe } from '@/lib/wardrobe'
import type { Suggestion } from '@/lib/engine'
import { t, tr } from '@/i18n'
import { toast, useApp } from './app'
import { useW } from './data'

export const outfitName = (w: Wardrobe, ids: string[]) => { const gs = ids.map((i) => w.garment.get(i)).filter(Boolean); const st = gs.find((g) => w.roleKey(g!) === 'statement') ?? gs.find((g) => ['fullbody', 'outer', 'top'].includes(w.slot(g!))) ?? gs[0]; const b = gs.find((g) => g !== st && ['bottom', 'shoes'].includes(w.slot(g!))); return st && b ? t('{a} with {b}', { a: st.name, b: b.name }) : st?.name ?? t('Outfit') }
export async function saveSuggestion(w: Wardrobe, ids: string[], s?: Suggestion, extra: object = {}) { return saveOutfit({ name: outfitName(w, ids), source: 'engine', explanation: s?.reasons.map(tr), ...extra }, ids.map((garmentId) => ({ garmentId }))) }
export async function wear(ids: string[], date = isoDate(), outfitId?: string) { const id = await recordWear(ids, date, { outfitId }); toast(t('Recorded as worn'), { action: { label: t('Undo'), run: () => void db.wearEvents.delete(id) } }); return id }
export async function schedule(w: Wardrobe, ids: string[], date: string, o: Partial<CalendarEvent> = {}) { const outfitId = o.outfitId ?? (await saveSuggestion(w, ids)); const row: CalendarEvent = { ...stamp(), title: outfitName(w, ids), kind: 'outfit', date, ...o, outfitId }; await db.events.add(row); return row.id }
export async function feedback(w: Wardrobe, ids: string[], verdict: Verdict, o: Partial<OutfitFeedback> = {}) { const row: OutfitFeedback = { ...stamp(), verdict, garmentIds: ids, reasons: [], origin: 'studio', facts: factsOf(ids, w), ...o }; await db.feedback.add(row); return row.id }

export function useWeather(): { days: DayWeather[]; today?: DayWeather } {
  const w = useW(), f = useApp((s) => s.forecast), p = w.t.settings.place, m = w.t.settings.manualWeather, d = isoDate()
  useEffect(() => { if (!p) { if (f) useApp.setState({ forecast: undefined }); return } if (f && f.place.name === p.name && Date.now() - f.fetchedAt < 36e5) return; const c = new AbortController(); forecast(p, c.signal).then((x) => useApp.setState({ forecast: x, weatherError: false })).catch((e) => e.name !== 'AbortError' && useApp.setState({ weatherError: true })); return () => c.abort() }, [p?.name, p?.lat]) // eslint-disable-line
  const days = f && p ? f.days : []; const manual = m && m.date === d ? m : undefined; return { days: manual ? [manual, ...days.filter((x) => x.date !== d)] : days, today: manual ?? days.find((x) => x.date === d) }
}
export async function refreshHealth() { try { useApp.setState({ health: await checkHealth(), healthError: undefined }) } catch (e) { useApp.setState({ health: undefined, healthError: e instanceof AIError ? e.code : 'server' }) } }
export function useHealth() { const s = useW().t.settings, h = useApp((x) => x.health); useEffect(() => { if (s.backendUrl && !s.localOnly) { if (!h) void refreshHealth() } else useApp.setState({ health: undefined }) }, [s.backendUrl, s.localOnly]); return s.localOnly ? undefined : h } // eslint-disable-line
export const aiMessage = (e: unknown): string => { const c = e instanceof AIError ? e.code : 'server'; const M: Record<string, string> = { local_only: 'Local-only mode is on, so nothing was sent.', no_backend: 'This needs your AI backend. Set it up in Settings.', limit: 'This would go over your monthly limit, so it was not sent.', consent: 'Personal photos need your consent first.', offline: 'You are offline. This runs when you reconnect.', auth: 'The backend rejected the access code.', unsupported: 'Your backend has no provider for this yet.', bad_response: 'The provider answered in an unexpected format. Nothing was saved.', server: 'The backend could not complete this.' }; return t(M[c]) + (c === 'server' && (e as Error)?.message && (e as Error).message !== 'server' ? ` (${(e as Error).message})` : '') }
