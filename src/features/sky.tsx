import { useMemo, useState } from 'react'
import { advice, condition, showTemp, type Forecast, type Hour } from '@/lib/weather'
import { day, t } from '@/i18n'
import { cx } from '@/ui/kit'
const wet = (c: number) => (c >= 51 && c <= 67) || c >= 80
const sky = (h: Hour, edge: boolean) => (!h.day ? '#1F2A44' : wet(h.code) ? '#A9B8C2' : edge ? '#EBBF9F' : h.code >= 3 ? '#CBD2D6' : '#BFD9E8')
/** Mexico City in one slim band: temperature, what to take, and the hours of the day to slide through. Another day also changes the outfit below. */
export function Sky({ f, units, date, onDate, onManual }: { f: Forecast; units: 'c' | 'f'; date: string; onDate: (d: string) => void; onManual: () => void }) {
  const now = f.now.at.slice(0, 10), nowH = Number(f.now.at.slice(11, 13)); const [hour, setHour] = useState<number>(); const hs = useMemo(() => f.hours.filter((h) => h.at.startsWith(date)), [f, date]); if (hs.length < 24) return null
  const at = hour ?? (date === now ? nowH : 14), h = hs[at], live = hour === undefined && date === now, edge = h.day && (!hs[Math.max(0, at - 1)].day || !hs[Math.min(23, at + 1)].day)
  const temp = live ? f.now.temp : h.temp, code = live ? f.now.code : h.code, label = `${String(at).padStart(2, '0')}:00`
  return <section aria-label={t('Weather in Mexico City')} className="mb-7"><div className={cx('px-4 pb-1 pt-3 transition-colors duration-500 md:px-5', h.day ? 'text-ink' : 'text-warm')} style={{ background: sky(h, edge) }}>
    <div className="flex items-center gap-4"><p className="font-serif text-[2.2rem] leading-none tabular-nums">{showTemp(temp, units)}</p><div className="min-w-0"><p className="text-[16px] font-medium leading-snug">{advice({ feels: live ? f.now.feels : h.feels, rain: h.rain }).map((a) => `${t(a)}.`).join(' ')}</p><p className="text-[13px] leading-snug">{t('Mexico City')}, {live ? t('now') : label}. {t(condition(code))}, {t('{n}% rain', { n: h.rain })}</p></div></div>
    <input type="range" min={0} max={23} step={1} value={at} onChange={(e) => setHour(Number(e.target.value))} aria-label={t('Hour of the day')} aria-valuetext={`${label}, ${showTemp(h.temp, units)}, ${t(condition(h.code))}`} className="hours block h-9 w-full" /></div>
    <div className="scroll-x -mx-5 items-center gap-1 px-5 md:mx-0 md:px-0">{f.days.filter((d) => d.date >= now).slice(0, 7).map((d) => <button key={d.date} type="button" aria-pressed={d.date === date} onClick={() => { onDate(d.date); setHour(undefined) }} className={cx('min-h-11 shrink-0 border-b-2 px-2.5 text-[13px]', d.date === date ? 'border-ink' : 'border-transparent text-muted hover:border-taupe')}><span className="inline-block first-letter:uppercase">{d.date === now ? t('Today') : day(d.date, { weekday: 'short' })}</span> {showTemp(d.tMax, units)}</button>)}<button type="button" className="ml-auto min-h-11 shrink-0 px-2 text-[13px] text-muted underline underline-offset-4" onClick={onManual}>{t('Set it by hand')}</button></div></section>
}
