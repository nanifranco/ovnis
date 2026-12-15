import { useState } from 'react'
import { MapPin } from 'lucide-react'
import type { DayWeather } from '@/db/types'
import { patchSettings } from '@/db/repo'
import { useApp } from '@/state/app'
import { useW } from '@/state/data'
import { condition, findPlaces, showTemp, type Place } from '@/lib/weather'
import { isoDate } from '@/lib/id'
import { day, getLang, t } from '@/i18n'
import { Button, IconButton, Input, NumField, Sheet, Toggle } from '@/ui/kit'
export function PlacePicker({ onPick }: { onPick: (p: Place) => void }) {
  const [q, setQ] = useState(''), [l, setL] = useState<(Place & { detail: string })[]>(), [e, setE] = useState<string>(), [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); setE(undefined); try { const r = await findPlaces(q, getLang()); setL(r); if (!r.length) setE(t('No city has that name.')) } catch { setE(t('City search needs a connection.')) } setBusy(false) }
  return <div><form className="flex gap-2" onSubmit={(x) => { x.preventDefault(); if (q.trim()) void go() }}><Input aria-label={t('City')} placeholder={t('City')} value={q} onChange={(x) => setQ(x.target.value)} /><Button type="submit" disabled={busy || !q.trim()}>{t('Search')}</Button><IconButton label={t('Use my location')} onClick={() => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => onPick({ name: t('My location'), lat: p.coords.latitude, lon: p.coords.longitude }), () => setE(t('Location permission was not given. Search for your city instead.'))) : setE(t('This browser does not share location.'))}><MapPin size={18} strokeWidth={1.5} /></IconButton></form>{e && <p role="alert" className="mt-2 text-wine">{e}</p>}{l?.map((p) => <button key={p.lat + p.detail} type="button" className="flex min-h-11 w-full items-center gap-2 border-b border-line text-left" onClick={() => { onPick({ name: p.name, lat: p.lat, lon: p.lon }); setL(undefined); setQ('') }}>{p.name}<span className="text-[13px] text-muted">{p.detail}</span></button>)}</div>
}
export function WeatherSheet({ open, onClose, days }: { open: boolean; onClose: () => void; days: DayWeather[] }) {
  const w = useW(), s = w.t.settings, f = useApp((x) => x.forecast), m = s.manualWeather?.date === isoDate() ? s.manualWeather : undefined, u = s.units; const [d, set] = useState<{ tMax?: number; tMin?: number; rain: boolean }>({ tMax: m?.tMax, tMin: m?.tMin, rain: (m?.rain ?? 0) > 50 })
  return <Sheet open={open} onClose={onClose} title={t('Weather')}>
    {f && s.place && <div className="mb-6"><p>{t('{place} now: {t}, feels like {f}', { place: s.place.name, t: showTemp(f.now.temp, u), f: showTemp(f.now.feels, u) })}</p><p className="text-[14px] text-muted">{t('Humidity {h}%, wind {w} km/h', { h: f.now.humidity, w: Math.round(f.now.wind) })}</p><div className="scroll-x mt-4 gap-5">{days.slice(0, 10).map((x) => <div key={x.date} className="shrink-0 text-[13px]"><div className="first-letter:uppercase">{day(x.date, { weekday: 'short', day: 'numeric' })}</div><div className="font-serif text-lg">{showTemp(x.tMax, u)} <span className="text-muted">{showTemp(x.tMin, u)}</span></div><div>{t(condition(x.code))}</div><div className="text-muted">{t('{n}% rain', { n: x.rain })}</div></div>)}</div></div>}
    <h3 className="mb-3">{t(s.place ? 'Change city' : 'Choose your city')}</h3><PlacePicker onPick={(p) => void patchSettings({ place: p, manualWeather: undefined })} />{s.place && <Button v="quiet" s="sm" className="mt-2" onClick={() => void patchSettings({ place: undefined })}>{t('Forget {x}', { x: s.place.name })}</Button>}
    <h3 className="mb-3 mt-8">{t('Or set today by hand')}</h3><div className="grid grid-cols-2 gap-3"><NumField label={t('High (°C)')} value={d.tMax} onChange={(v) => set({ ...d, tMax: v })} /><NumField label={t('Low (°C)')} value={d.tMin} onChange={(v) => set({ ...d, tMin: v })} /></div><Toggle label={t('Rain expected')} checked={d.rain} onChange={(v) => set({ ...d, rain: v })} />
    <div className="flex gap-2"><Button v="solid" disabled={d.tMax == null || d.tMin == null} onClick={() => { void patchSettings({ manualWeather: { date: isoDate(), tMax: Math.max(d.tMax!, d.tMin!), tMin: Math.min(d.tMax!, d.tMin!), rain: d.rain ? 80 : 0, wind: 0, source: 'manual' } }); onClose() }}>{t('Use for today')}</Button>{m && <Button onClick={() => void patchSettings({ manualWeather: undefined })}>{t('Clear')}</Button>}</div><p className="mt-6 text-[13px] text-muted">{t('Forecasts by Open-Meteo.com (CC BY 4.0).')}</p>
  </Sheet>
}
