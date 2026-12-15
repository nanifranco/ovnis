import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { findPlaces, type Place } from '@/lib/weather'
import { getLang, t } from '@/i18n'
import { Button, IconButton, Input } from '@/ui/kit'
export function PlacePicker({ onPick }: { onPick: (p: Place) => void }) {
  const [q, setQ] = useState(''), [l, setL] = useState<(Place & { detail: string })[]>(), [e, setE] = useState<string>(), [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); setE(undefined); try { const r = await findPlaces(q, getLang()); setL(r); if (!r.length) setE(t('No city has that name.')) } catch { setE(t('City search needs a connection.')) } setBusy(false) }
  return <div><form className="flex gap-2" onSubmit={(x) => { x.preventDefault(); if (q.trim()) void go() }}><Input aria-label={t('City')} placeholder={t('City')} value={q} onChange={(x) => setQ(x.target.value)} /><Button type="submit" disabled={busy || !q.trim()}>{t('Search')}</Button><IconButton label={t('Use my location')} onClick={() => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => onPick({ name: t('My location'), lat: p.coords.latitude, lon: p.coords.longitude }), () => setE(t('Location permission was not given. Search for your city instead.'))) : setE(t('This browser does not share location.'))}><MapPin size={18} strokeWidth={1.5} /></IconButton></form>{e && <p role="alert" className="mt-2 text-wine">{e}</p>}{l?.map((p) => <button key={p.lat + p.detail} type="button" className="flex min-h-11 w-full items-center gap-2 border-b border-line text-left" onClick={() => { onPick({ name: p.name, lat: p.lat, lon: p.lon }); setL(undefined); setQ('') }}>{p.name}<span className="text-[13px] text-muted">{p.detail}</span></button>)}</div>
}
