import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { patchSettings } from '@/db/repo'
import { useW } from '@/state/data'
import { findPlaces, type Place } from '@/lib/weather'
import { isoDate } from '@/lib/id'
import { getLang, t } from '@/i18n'
import { Button, IconButton, Input, NumField, Sheet, Toggle } from '@/ui/kit'
export function PlacePicker({ onPick }: { onPick: (p: Place) => void }) {
  const [q, setQ] = useState(''), [l, setL] = useState<(Place & { detail: string })[]>(), [e, setE] = useState<string>(), [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); setE(undefined); try { const r = await findPlaces(q, getLang()); setL(r); if (!r.length) setE(t('No city has that name.')) } catch { setE(t('City search needs a connection.')) } setBusy(false) }
  return <div><form className="flex gap-2" onSubmit={(x) => { x.preventDefault(); if (q.trim()) void go() }}><Input aria-label={t('City')} placeholder={t('City')} value={q} onChange={(x) => setQ(x.target.value)} /><Button type="submit" disabled={busy || !q.trim()}>{t('Search')}</Button><IconButton label={t('Use my location')} onClick={() => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => onPick({ name: t('My location'), lat: p.coords.latitude, lon: p.coords.longitude }), () => setE(t('Location permission was not given. Search for your city instead.'))) : setE(t('This browser does not share location.'))}><MapPin size={18} strokeWidth={1.5} /></IconButton></form>{e && <p role="alert" className="mt-2 text-wine">{e}</p>}{l?.map((p) => <button key={p.lat + p.detail} type="button" className="flex min-h-11 w-full items-center gap-2 border-b border-line text-left" onClick={() => { onPick({ name: p.name, lat: p.lat, lon: p.lon }); setL(undefined); setQ('') }}>{p.name}<span className="text-[13px] text-muted">{p.detail}</span></button>)}</div>
}
export function WeatherSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const w = useW(), s = w.t.settings, m = s.manualWeather?.date === isoDate() ? s.manualWeather : undefined; const [d, set] = useState<{ tMax?: number; tMin?: number; rain: boolean }>({ tMax: m?.tMax, tMin: m?.tMin, rain: (m?.rain ?? 0) > 50 })
  return <Sheet open={open} onClose={onClose} title={t('Set it by hand')}>
    <p className="mb-5 text-muted">{t('For today only. Tomorrow it checks Mexico City again.')}</p><div className="grid grid-cols-2 gap-3"><NumField label={t('High (°C)')} value={d.tMax} onChange={(v) => set({ ...d, tMax: v })} /><NumField label={t('Low (°C)')} value={d.tMin} onChange={(v) => set({ ...d, tMin: v })} /></div><Toggle label={t('Rain expected')} checked={d.rain} onChange={(v) => set({ ...d, rain: v })} />
    <div className="flex gap-2"><Button v="solid" disabled={d.tMax == null || d.tMin == null} onClick={() => { void patchSettings({ manualWeather: { date: isoDate(), tMax: Math.max(d.tMax!, d.tMin!), tMin: Math.min(d.tMax!, d.tMin!), rain: d.rain ? 80 : 0, wind: 0, source: 'manual' } }); onClose() }}>{t('Use for today')}</Button>{m && <Button onClick={() => void patchSettings({ manualWeather: undefined })}>{t('Use Mexico City')}</Button>}</div><p className="mt-6 text-[13px] text-muted">{t('Forecasts by Open-Meteo.com (CC BY 4.0).')}</p>
  </Sheet>
}
