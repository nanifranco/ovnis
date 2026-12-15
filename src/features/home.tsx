import { useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { suggest, weatherRequest } from '@/lib/engine'
import { unwornFor } from '@/lib/analytics'
import { closetLink } from '@/lib/filters'
import { seasonNow, showTemp } from '@/lib/weather'
import { isoDate } from '@/lib/id'
import { loadWeather, saveSuggestion, outfitName, useWeather, wear } from '@/state/actions'
import { toast, useApp } from '@/state/app'
import { useW } from '@/state/data'
import { day, t, tr } from '@/i18n'
import { Button, Empty, IconButton, LinkButton, More, Section } from '@/ui/kit'
import { FlatLay, OutfitLay, Rail } from '@/ui/media'
import { looks } from './planner'
import { SampleBar } from './samplebar'
import { Sky } from './sky'

const NAMES = { planned: 'You want to wear', recent: 'Recently added', forgotten: 'Waiting to be worn' }
export function Home() {
  const w = useW(), nav = useNavigate(), { today, days } = useWeather(), f = useApp((s) => s.forecast), err = useApp((s) => s.weatherError), guess = useApp((s) => s.placeGuess), units = w.t.settings.units, season = seasonNow(f?.place.lat); const [seed, setSeed] = useState(() => Number(isoDate().replaceAll('-', ''))), [pickDay, setPick] = useState<string>(); const here = f?.now.at.slice(0, 10), date = pickDay ?? here, wxDay = pickDay && pickDay !== here ? days.find((d) => d.date === pickDay) ?? today : today
  const r = useMemo(() => suggest(w, { count: 4, seed, occasion: 'everyday', ...(wxDay ? weatherRequest(wxDay) : { season }), avoidRecentDays: 2 }), [w, seed, wxDay]); const act = w.active()
  const hour = new Date().getHours(), hi = t(hour < 12 ? 'Good morning' : hour < 19 ? 'Good afternoon' : 'Good evening'), name = w.t.style.name?.trim()
  const visible = ['today', 'planned', 'recent', 'forgotten']
  const main = r.outfits[0]?.ids
  const forgotten = useMemo(() => unwornFor(w, w.usable(), 45), [w])
  const blocks: Record<string, React.ReactNode> = {
    today: main && <section key="today" className="mb-12 grid gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-12">
      <FlatLay ids={main} full className="mx-auto w-full max-w-[620px]" />
      <div className="flex flex-col md:justify-center">{wxDay && <p className="mb-1.5 text-[14px] text-muted">{t(wxDay === today ? 'For today, {a} to {b}' : 'For {d}, {a} to {b}', { d: day(wxDay.date, { weekday: 'long' }), a: showTemp(wxDay.tMin, units), b: showTemp(wxDay.tMax, units) })}</p>}<h2>{outfitName(w, main)}</h2><ul className="mt-4 max-w-[46ch] space-y-2">{r.outfits[0].reasons.slice(0, 3).map((x, i) => <li key={i}>{tr(x)}</li>)}{r.missing.map((x, i) => <li key={'m' + i} className="text-muted">{tr(x)}</li>)}</ul>
        <div className="mt-6 flex flex-wrap gap-2"><Button v="solid" onClick={() => void wear(main)}>{t('Wear today')}</Button><Button onClick={async () => { const id = await saveSuggestion(w, main, r.outfits[0]); toast(t('Outfit saved'), { action: { label: t('Open'), run: () => nav(`/studio/outfits/${id}`) } }) }}>{t('Save')}</Button><IconButton label={t('Another outfit')} onClick={() => setSeed(seed + 1)}><RefreshCw size={18} strokeWidth={1.5} /></IconButton></div></div></section>,
    planned: (() => { const l = looks(w).filter((x) => x.want).slice(0, 4); return l.length ? <Section key="planned" title={t(NAMES.planned)} action={<More to="/planner">{t('Open planner')}</More>}><div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">{l.map((x) => <button key={x.key} type="button" className="min-w-0 text-left" onClick={() => nav(`/studio/outfits/${x.outfitId}`)}><OutfitLay id={x.outfitId!} /><span className="mt-2 block truncate text-[14px]">{x.name}</span></button>)}</div></Section> : null })(),
    recent: !!act.length && <Section key="recent" title={t(NAMES.recent)} action={<More to="/closet">{t('Open closet')}</More>}><Rail ids={act.slice(0, 10).map((g) => g.id)} /></Section>,
    forgotten: forgotten.length > 0 && w.t.wearEvents.length > 0 && <Section key="forgotten" title={t(NAMES.forgotten)} action={<More to={closetLink({ ids: forgotten.map((g) => g.id) })}>{t('See all {n}', { n: forgotten.length })}</More>}><Rail ids={forgotten.slice(0, 10).map((g) => g.id)} caption={(g) => { const l = w.lastWorn(g.id); return l ? t('Last worn {d}', { d: day(l) }) : t('Not worn yet') }} /></Section>,
  }
  return <div className="mx-auto w-full max-w-[1360px] px-5 pb-28 pt-3 md:px-9 md:pb-16 md:pt-5">
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-3"><div><h1>{name ? `${hi}, ${name}` : hi}</h1><p className="mt-1.5 text-muted first-letter:uppercase">{day(isoDate(), { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></header>
    {f && date ? <Sky f={f} units={units} date={date} onDate={setPick} guess={guess} /> : err ? <div className="mb-7 flex flex-wrap items-center gap-3 border-y border-line py-3"><p className="mr-auto">{t('The weather could not be loaded.')}</p><Button s="sm" onClick={() => void loadWeather(true)}>{t('Try again')}</Button></div> : <div className="skeleton mb-7 h-[210px]" />}
    {(!act.length || w.t.garments.some((g) => g.sample)) && <div className="mb-10"><SampleBar /></div>}
    {!act.length ? <FirstRun /> : !main && <div className="mb-12"><Empty title={t('A few more pieces and outfits will appear here')} actions={<LinkButton to="/add" v="solid">{t('Add garments')}</LinkButton>}>{r.missing.map(tr).join(' ') || t('An outfit needs a top and a bottom, or a dress. Shoes complete it.')}</Empty></div>}
    {visible.map((k) => blocks[k])}
  </div>
}
function FirstRun() { return <div className="mb-12 border-t border-line">
  {([['Photograph what you own', 'Start with five pieces you wear every week. A photo on the bed or on a hanger is enough: the background is removed on this device.', '/add', 'Add garments', true], ['Save looks you like', 'Screenshots work. They guide the outfits made from your own clothes.', '/inspiration', 'Add inspiration', false]] as const).map(([h, p, to, l, s]) => <div key={to} className="grid items-center gap-4 border-b border-line py-8 md:grid-cols-[1fr_1fr_auto] md:gap-10"><h2>{t(h)}</h2><p className="max-w-[52ch] text-muted">{t(p)}</p><LinkButton to={to} v={s ? 'solid' : 'line'} className="justify-self-start">{t(l)}</LinkButton></div>)}</div> }
