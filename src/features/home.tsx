import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { suggest, weatherRequest } from '@/lib/engine'
import { roleComposition, unwornFor } from '@/lib/analytics'
import { gaps } from '@/lib/shopping'
import { closetLink } from '@/lib/filters'
import { seasonNow, showTemp } from '@/lib/weather'
import { isoDate } from '@/lib/id'
import { patchSettings } from '@/db/repo'
import { loadWeather, saveSuggestion, outfitName, useWeather, wear } from '@/state/actions'
import { toast, useApp } from '@/state/app'
import { useW } from '@/state/data'
import { day, t, tr } from '@/i18n'
import { Button, cx, Empty, IconButton, LinkButton, More, Section, Sheet } from '@/ui/kit'
import { FlatLay, Img, OutfitLay, Rail } from '@/ui/media'
import { looks } from './planner'
import { SampleBar } from './samplebar'
import { Sky } from './sky'
import { WeatherSheet } from './weathersheet'
import { RoleBars } from './rolebars'

const NAMES: Record<string, string> = { today: "Today's outfit", alternatives: 'Other options for today', planned: 'You want to wear', recent: 'Recently added', inspiration: 'Recently saved', forgotten: 'Waiting to be worn', ideas: 'This week, try', composition: 'What your closet is made of', shopping: 'Worth buying' }
export function Home() {
  const w = useW(), nav = useNavigate(), { today, days } = useWeather(), err = useApp((s) => s.weatherError), units = w.t.settings.units, season = seasonNow(); const [seed, setSeed] = useState(() => Number(isoDate().replaceAll('-', ''))), [wx, setWx] = useState(false), [cfg, setCfg] = useState(false), f = useApp((s) => s.forecast), [pickDay, setPick] = useState<string>(); const here = f?.now.at.slice(0, 10), date = pickDay ?? here, manual = today?.source === 'manual', wxDay = pickDay && pickDay !== here ? days.find((d) => d.date === pickDay) ?? today : today
  const r = useMemo(() => suggest(w, { count: 4, seed, occasion: 'everyday', ...(wxDay ? weatherRequest(wxDay) : { season }), avoidRecentDays: 2 }), [w, seed, wxDay]); const act = w.active()
  const hour = new Date().getHours(), hi = t(hour < 12 ? 'Good morning' : hour < 19 ? 'Good afternoon' : 'Good evening'), name = w.t.style.name?.trim()
  const order = [...w.t.settings.homeSections, ...Object.keys(NAMES).filter((k) => !w.t.settings.homeSections.some((s) => s.id === k)).map((id) => ({ id, hidden: false }))].filter((s) => NAMES[s.id])
  const main = r.outfits[0]?.ids
  const forgotten = useMemo(() => unwornFor(w, w.usable(), 45), [w]); const idea = useMemo(() => forgotten.slice(0, 3).flatMap((g) => suggest(w, { locked: [g.id], count: 1, seed, ...weatherRequest(today) }).outfits.slice(0, 1)), [forgotten, seed, today]) // eslint-disable-line
  const buy = useMemo(() => (act.length >= 8 ? gaps(w).gaps.filter((g) => g.priority === 'High' && g.section !== 'Low-priority purchases').slice(0, 3) : []), [w]) // eslint-disable-line
  const blocks: Record<string, React.ReactNode> = {
    today: main && <section key="today" className="mb-12 grid gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-12">
      <FlatLay ids={main} full className="mx-auto w-full max-w-[620px]" />
      <div className="flex flex-col md:justify-center">{wxDay && <p className="mb-1.5 text-[14px] text-muted">{t(wxDay === today ? 'For today, {a} to {b}' : 'For {d}, {a} to {b}', { d: day(wxDay.date, { weekday: 'long' }), a: showTemp(wxDay.tMin, units), b: showTemp(wxDay.tMax, units) })}</p>}<h2>{outfitName(w, main)}</h2><ul className="mt-4 max-w-[46ch] space-y-2">{r.outfits[0].reasons.slice(0, 3).map((x, i) => <li key={i}>{tr(x)}</li>)}{r.missing.map((x, i) => <li key={'m' + i} className="text-muted">{tr(x)}</li>)}</ul>
        <div className="mt-6 flex flex-wrap gap-2"><Button v="solid" onClick={() => void wear(main)}>{t('Wear today')}</Button><Button onClick={async () => { const id = await saveSuggestion(w, main, r.outfits[0]); toast(t('Outfit saved'), { action: { label: t('Open'), run: () => nav(`/studio/outfits/${id}`) } }) }}>{t('Save')}</Button><IconButton label={t('Another outfit')} onClick={() => setSeed(seed + 1)}><RefreshCw size={18} strokeWidth={1.5} /></IconButton></div></div></section>,
    alternatives: r.outfits.length > 1 && <Section key="alternatives" title={t(NAMES.alternatives)} action={<More to="/studio">{t('Open Style studio')}</More>}><div className="scroll-x -mx-5 gap-4 px-5 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:px-0">{r.outfits.slice(1, 4).map((o) => <button key={o.signature} type="button" className="w-[62vw] shrink-0 text-left md:w-auto" onClick={() => nav(`/studio/canvas?ids=${o.ids.join(',')}`)}><FlatLay ids={o.ids} /><span className="mt-2 block truncate text-[14px]">{outfitName(w, o.ids)}</span></button>)}</div></Section>,
    planned: (() => { const l = looks(w).filter((x) => x.want).slice(0, 4); return l.length ? <Section key="planned" title={t(NAMES.planned)} action={<More to="/planner">{t('Open planner')}</More>}><div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">{l.map((x) => <button key={x.key} type="button" className="min-w-0 text-left" onClick={() => nav(`/studio/outfits/${x.outfitId}`)}><OutfitLay id={x.outfitId!} /><span className="mt-2 block truncate text-[14px]">{x.name}</span></button>)}</div></Section> : null })(),
    recent: !!act.length && <Section key="recent" title={t(NAMES.recent)} action={<More to="/closet">{t('Open closet')}</More>}><Rail ids={act.slice(0, 10).map((g) => g.id)} /></Section>,
    inspiration: !!w.t.inspiration.length && <Section key="inspiration" title={t(NAMES.inspiration)} action={<More to="/inspiration">{t('Open inspiration')}</More>}><div className="scroll-x -mx-5 gap-3 px-5 md:mx-0 md:px-0">{w.t.inspiration.slice(0, 8).map((i) => <button key={i.id} type="button" aria-label={i.notes || t('Open saved look')} className="h-56 shrink-0 md:h-72" style={{ aspectRatio: `${Math.min(1.2, i.width / i.height)}` }} onClick={() => nav(`/inspiration/${i.id}`)}><Img id={i.thumbId} alt="" fit="cover" className="size-full" /></button>)}</div></Section>,
    forgotten: forgotten.length > 0 && w.t.wearEvents.length > 0 && <Section key="forgotten" title={t(NAMES.forgotten)} action={<More to={closetLink({ ids: forgotten.map((g) => g.id) })}>{t('See all {n}', { n: forgotten.length })}</More>}><Rail ids={forgotten.slice(0, 10).map((g) => g.id)} caption={(g) => { const l = w.lastWorn(g.id); return l ? t('Last worn {d}', { d: day(l) }) : t('Not worn yet') }} /></Section>,
    ideas: idea.length > 0 && <Section key="ideas" title={t(NAMES.ideas)}><div className="grid gap-x-8 gap-y-6 lg:grid-cols-3">{idea.map((o) => <button key={o.signature} type="button" className="grid grid-cols-[110px_1fr] gap-4 text-left" onClick={() => nav(`/studio/canvas?ids=${o.ids.join(',')}`)}><FlatLay ids={o.ids} /><span className="self-center"><span className="font-serif text-[1.15rem] leading-tight">{outfitName(w, o.ids)}</span><span className="mt-1 block text-[14px] text-muted">{o.reasons[0] && tr(o.reasons[0])}</span></span></button>)}</div></Section>,
    composition: act.length > 0 && <Section key="composition" title={t(NAMES.composition)} action={<More to="/insights?tab=composition">{t('Open insights')}</More>}><RoleBars rows={roleComposition(w, act)} /></Section>,
    shopping: buy.length > 0 && <Section key="shopping" title={t(NAMES.shopping)} action={<More to="/shopping/gaps">{t('See why')}</More>}><ul className="divide-y divide-line border-y border-line">{buy.map((g) => <li key={g.key} className="flex flex-wrap items-baseline justify-between gap-x-6 py-3"><span className="font-serif text-[1.15rem]">{t('{item} in {color}', { item: t(g.idea.name), color: `~${g.color || 'any colour'}` })}</span><span className="text-muted">{t(g.core ? 'Completes {n} outfits' : 'Goes over {n} outfits', { n: g.combos })}</span></li>)}</ul></Section>,
  }
  const visible = order.filter((s) => !s.hidden); const move = (i: number, d: number) => { const a = [...order]; const [x] = a.splice(i, 1); a.splice(i + d, 0, x); void patchSettings({ homeSections: a }) }
  return <div className="mx-auto w-full max-w-[1360px] px-5 pb-28 pt-3 md:px-9 md:pb-16 md:pt-5">
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-3"><div><h1>{name ? `${hi}, ${name}` : hi}</h1><p className="mt-1.5 text-muted first-letter:uppercase">{day(isoDate(), { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
      <div className="flex items-center gap-1">{act.length > 0 && <Button v="quiet" s="sm" onClick={() => setCfg(true)}>{t('Customize')}</Button>}</div></header>
    {manual ? <button type="button" className="mb-8 flex min-h-11 w-full flex-wrap items-baseline gap-x-3 border-y border-line py-3 text-left" onClick={() => setWx(true)}><span className="font-serif text-xl">{showTemp(today!.tMax, units)}</span><span className="text-muted">/ {showTemp(today!.tMin, units)}</span><span>{t('Set by hand')}</span><span className="ml-auto underline underline-offset-4">{t('Change')}</span></button> : f && date ? <Sky f={f} units={units} date={date} onDate={setPick} onManual={() => setWx(true)} /> : err ? <div className="mb-8 flex flex-wrap items-center gap-3 border-y border-line py-4"><p className="mr-auto">{t('The weather of Mexico City could not be loaded.')}</p><Button s="sm" onClick={() => void loadWeather(true)}>{t('Try again')}</Button><Button s="sm" v="quiet" onClick={() => setWx(true)}>{t('Set it by hand')}</Button></div> : <div className="skeleton mb-10 h-[280px]" />}
    {(!act.length || w.t.garments.some((g) => g.sample)) && <div className="mb-10"><SampleBar /></div>}
    {!act.length ? <FirstRun /> : !main && <div className="mb-12"><Empty title={t('A few more pieces and outfits will appear here')} actions={<LinkButton to="/add" v="solid">{t('Add garments')}</LinkButton>}>{r.missing.map(tr).join(' ') || t('An outfit needs a top and a bottom, or a dress. Shoes complete it.')}</Empty></div>}
    {visible.map((s) => blocks[s.id])}
    <WeatherSheet open={wx} onClose={() => setWx(false)} />
    <Sheet open={cfg} onClose={() => setCfg(false)} title={t('Customize home')}><ul>{order.map((s, i) => <li key={s.id} className={cx('flex items-center border-b border-line', s.hidden && 'text-muted')}><span className="flex-1">{t(NAMES[s.id])}</span><IconButton label={t('Move up')} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16} /></IconButton><IconButton label={t('Move down')} disabled={i === order.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></IconButton><IconButton label={t(s.hidden ? 'Show' : 'Hide')} onClick={() => void patchSettings({ homeSections: order.map((x) => (x.id === s.id ? { ...x, hidden: !x.hidden } : x)) })}>{s.hidden ? <EyeOff size={17} /> : <Eye size={17} />}</IconButton></li>)}</ul></Sheet>
  </div>
}
function FirstRun() { const w = useW(); return <div className="mb-12 border-t border-line">
  {([['Photograph what you own', 'Start with five pieces you wear every week. A photo on the bed or on a hanger is enough: the background is removed on this device.', '/add', 'Add garments', true], ['Tell it how you like to dress', 'A few sliders and colours. You can leave it half done and come back.', '/profile', w.t.style.done ? 'Edit Style DNA' : 'Start Style DNA', false], ['Save looks you like', 'Screenshots work. They guide the outfits made from your own clothes.', '/inspiration', 'Add inspiration', false]] as const).map(([h, p, to, l, s]) => <div key={to} className="grid items-center gap-4 border-b border-line py-8 md:grid-cols-[1fr_1fr_auto] md:gap-10"><h2>{t(h)}</h2><p className="max-w-[52ch] text-muted">{t(p)}</p><LinkButton to={to} v={s ? 'solid' : 'line'} className="justify-self-start">{t(l)}</LinkButton></div>)}</div> }
