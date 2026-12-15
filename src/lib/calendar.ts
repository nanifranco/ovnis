import type { CalendarEvent } from '@/db/types'
import { stamp } from './id'
/** Reads the events of an exported .ics file (Google, Apple and Outlook calendars all produce one). */
export function parseICS(txt: string): Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>[] {
  const lines = txt.replace(/\r?\n[ \t]/g, '').split(/\r?\n/); const out: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>[] = []; let e: Record<string, string> | null = null; const un = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')
  for (const l of lines) { if (l === 'BEGIN:VEVENT') e = {}; else if (l === 'END:VEVENT') { if (e?.DTSTART) { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?/.exec(e.DTSTART); if (m) { let date = `${m[1]}-${m[2]}-${m[3]}`, time = m[4] ? `${m[4]}:${m[5]}` : undefined; if (m[6]) { const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])); date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` } out.push({ date, time, title: un(e.SUMMARY ?? '—'), notes: e.LOCATION ? un(e.LOCATION) : undefined, kind: 'event', externalId: `ics:${e.UID ?? e.DTSTART + e.SUMMARY}` }) } } e = null } else if (e) { const i = l.indexOf(':'); if (i > 0) { const k = l.slice(0, i).split(';')[0]; e[k] ??= l.slice(i + 1) } } }
  return out
}
declare global { interface Window { google?: any } }
/** Google Calendar through Google Identity Services. Read-only, token kept in memory. Needs your own OAuth client ID. */
export async function googleEvents(clientId: string, from: string, to: string): Promise<ReturnType<typeof parseICS>> {
  if (!window.google?.accounts) await new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = () => ok(); s.onerror = () => no(new Error('Google sign-in could not be loaded.')); document.head.append(s) })
  const token = await new Promise<string>((ok, no) => window.google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: 'https://www.googleapis.com/auth/calendar.events.readonly', callback: (r: any) => (r.access_token ? ok(r.access_token) : no(new Error(r.error ?? 'denied'))), error_callback: (e: any) => no(new Error(e.type ?? 'closed')) }).requestAccessToken())
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${from}T00:00:00Z&timeMax=${to}T23:59:59Z`, { headers: { authorization: `Bearer ${token}` } }); if (!r.ok) throw new Error(`Google Calendar: HTTP ${r.status}`)
  return ((await r.json()).items ?? []).map((i: any) => ({ date: (i.start?.date ?? i.start?.dateTime ?? '').slice(0, 10), time: i.start?.dateTime?.slice(11, 16), title: i.summary ?? '—', notes: i.location, kind: 'event' as const, externalId: `google:${i.id}` })).filter((e: any) => e.date)
}
export const toRow = (e: ReturnType<typeof parseICS>[number]): CalendarEvent => ({ ...stamp(), ...e })
