import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check, Copy, Download, Heart, Pencil, Plus, Share2, Trash2, X } from 'lucide-react'
import { db } from '@/db/db'
import { deleteOutfit, restoreTrash, saveOutfit, setLabels } from '@/db/repo'
import { download } from '@/db/backup'
import { OCCASIONS, type Garment } from '@/db/types'
import { comboKey, context, scoreOutfit, hoursRequest, suggest, weatherRequest, type Request, type Result, type Suggestion } from '@/lib/engine'
import { DRESS, type Dress, type Time } from '@/lib/dress'
import type { Wardrobe } from '@/lib/wardrobe'
import { run } from '@/ai/client'
import { pickResult, type Health } from '@/ai/schemas'
import { familyOf } from '@/lib/color'
import { isoDate, stamp } from '@/lib/id'
import { setWant, useHealth, useWeather, wear } from '@/state/actions'
import { toast, useApp } from '@/state/app'
import { useBackend, useW } from '@/state/data'
import { day, getLang, t, tr } from '@/i18n'
import { Button, Chips, cx, Empty, IconButton, LinkButton, Note, NotHere, Page, Rating, Seg, SelectField, Tabs, TextField } from '@/ui/kit'
import { GarmentImg, layItems, OutfitLay, Rail, renderLay } from '@/ui/media'
import { OutfitCard } from './outfitcard'
import { AiVisual } from './visualize'

export const StudioTabs = () => <Tabs items={[['/studio', t('Create')], ['/studio/discover', t('Discover')]]} extra={[['/studio/capsules', t('Capsules')], ['/studio/formulas', t('Formulas')], ['/studio/challenges', t('Challenges')]]} />
/** The free AI chooses among combinations that already follow the rules; it can never invent a garment. */
async function choose(w: Wardrobe, l: Suggestion[], r: Request, h: Health): Promise<{ list: Suggestion[]; why: string[] }> {
  const say = (g: Garment) => [g.name, w.sub(g)?.name, g.primaryColor && familyOf(g.primaryColor), g.pattern !== 'solid' && g.pattern, g.material, g.fit, g.details?.slice(0, 120)].filter(Boolean).join(', ')
  const p = await run('chat', '/v1/pick', pickResult, { language: getLang(), style: DRESS.find((d) => d[0] === r.dress)?.[1], time: r.time, temp: r.temp, rain: r.rain, outfits: l.map((o) => o.ids.map((i) => say(w.garment.get(i)!))) }, { h })
  const seen = new Set<number>(), ok = p.picks.filter((x) => x.n < l.length && !seen.has(x.n) && seen.add(x.n)).slice(0, 3); if (!ok.length) throw new Error('none'); return { list: ok.map((x) => l[x.n]), why: ok.map((x) => x.why) }
}
export function Studio() {
  const w = useW(), [sp] = useSearchParams(), { today } = useWeather(), f = useApp((s) => s.forecast), h = useHealth(), [seed, setSeed] = useState(() => Date.now() % 1e6), [dress, setDress] = useState<Dress>(), [time, setTime] = useState<Time>(() => { const k = new Date().getHours(); return k >= 18 || k < 5 ? 'night' : 'day' }), [locked, setLocked] = useState<string[]>(() => (sp.get('with') ? [sp.get('with')!] : [])), [res, setRes] = useState<Result>(), [why, setWhy] = useState<string[]>([]), [ai, setAi] = useState<'busy' | 'done' | 'failed'>(); const turn = useRef(0), out = useRef<HTMLDivElement>(null)
  const wx = today && f ? hoursRequest(f.hours.filter((x) => x.at.startsWith(today.date)), time) : {}
  const req = (d = dress, tm = time, s = seed, lk = locked): Request => ({ count: 3, seed: s, locked: lk, dress: d, time: tm, ...weatherRequest(today), ...(today && f ? hoursRequest(f.hours.filter((x) => x.at.startsWith(today.date)), tm) : {}) })
  const go = (d = dress, tm = time, s = seed) => {
    const r = req(d, tm, s), free = !!h?.capabilities.pick, all = suggest(w, { ...r, count: free ? 9 : 3 }), n = ++turn.current; setRes({ ...all, outfits: all.outfits.slice(0, 3) }); setWhy([]); setAi(undefined)
    if (free && all.outfits.length > 3) { setAi('busy'); choose(w, all.outfits, r, h!).then((x) => { if (n === turn.current) { setRes({ ...all, outfits: x.list }); setWhy(x.why); setAi('done') } }).catch(() => { if (n === turn.current) setAi('failed') }) }
  }
  useEffect(() => { if (sp.get('with') || sp.get('auto')) go() }, []) // eslint-disable-line
  if (w.usable().length < 2) return <Page title={t('Outfits')}><StudioTabs /><Empty title={t('Outfits are made only from what you own')} actions={<LinkButton v="solid" to="/add">{t('Add garments')}</LinkButton>}>{t('An outfit needs a top and a bottom, or a dress. Shoes complete it.')}</Empty></Page>
  return <Page title={t('Outfits')} actions={<LinkButton to="/studio/canvas"><Plus size={16} />{t('Blank canvas')}</LinkButton>}><StudioTabs />
    <h2 className="mb-4">{t('What are you dressing for?')}</h2>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{DRESS.map(([k, l]) => <button key={k} type="button" aria-pressed={dress === k} onClick={() => { const s = dress === k ? seed + 1 : seed; setSeed(s); setDress(k); go(k, time, s) }} className={cx('min-h-14 rounded-sm border px-4 text-left text-[15px] transition-colors', dress === k ? 'border-ink bg-ink text-warm' : 'border-line bg-warm hover:border-ink')}>{t(l)}</button>)}</div>
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2"><Seg label={t('Time of day')} value={time} onChange={(v) => { setTime(v); if (res) go(dress, v) }} options={[['day', t('Day')], ['night', t('Night')]]} />{wx.temp != null && <span className="text-[14px] text-muted">{t(time === 'day' ? 'Around {t}° during the day' : 'Around {t}° tonight', { t: wx.temp })}{wx.rain && `, ${t('with rain')}`}</span>}</div>
    {locked.length > 0 && <div className="mt-5"><p className="mb-2 text-[13px] text-muted">{t('Pieces it must include')}</p><div className="flex flex-wrap items-center gap-2">{locked.map((i) => w.garment.get(i)).filter(Boolean).map((g) => <button key={g!.id} type="button" aria-label={t('Remove {x}', { x: g!.name })} title={g!.name} onClick={() => setLocked(locked.filter((x) => x !== g!.id))} className="relative"><GarmentImg g={g!} className="h-20 w-16 bg-warm" /><X size={14} className="absolute right-0.5 top-0.5 bg-ivory" /></button>)}</div></div>}
    <div ref={out} className="pt-8" aria-live="polite">{res && <>{res.missing.map((m, i) => <div key={i} className="mb-4"><Note tone="warn">{tr(m)}</Note></div>)}
      <div className="mb-7 flex flex-wrap items-center gap-x-4 gap-y-2">{res.outfits.length > 0 && <Button v="solid" onClick={() => { const s = seed + 1; setSeed(s); go(dress, time, s) }}>{t('Show others')}</Button>}<span className="text-[14px] text-muted">{ai === 'busy' ? t('The AI is choosing the best ones…') : ai === 'done' ? t('Chosen by the AI from your combinations') : ai === 'failed' ? t('The AI did not answer, so these follow the style rules.') : !h?.capabilities.pick && <Link className="underline underline-offset-4" to="/settings?s=ai">{t('Connect free AI so it chooses the best ones')}</Link>}</span></div>
      <div className="grid gap-9">{res.outfits.map((o, i) => <OutfitCard key={i + o.signature} s={why[i] ? { ...o, reasons: [{ key: '{why}', vars: { why: why[i] } }, ...o.reasons.slice(0, 2)] } : o} request={req()} locked={locked} onLock={(id) => setLocked(locked.includes(id) ? locked.filter((x) => x !== id) : [...locked, id])} onChange={(ids) => { setWhy([]); setRes({ ...res, outfits: res.outfits.map((x, j) => { if (j !== i) return x; const s = scoreOutfit(context(w, req()), ids); return { ...x, ids, ...s, reasons: [], tips: [], signature: comboKey(ids) } }) }) }} />)}</div>
      {!res.outfits.length && !res.missing.length && <Empty title={t('No combination meets every condition')} />}</>}</div></Page>
}
export const useOutfitCollections = () => useLiveQuery(() => db.outfitCollections.toArray(), []) ?? []
export function OutfitPage() {
  const backend = useBackend()
  const { id = '' } = useParams(), w = useW(), nav = useNavigate(), o = w.t.outfits.find((x) => x.id === id), oc = useOutfitCollections(); const its = w.itemsOf(id), ids = its.map((i) => i.garmentId); const versions = useMemo(() => w.t.outfits.filter((x) => x.id !== id && (x.versionOf ?? x.id) === (o?.versionOf ?? o?.id)), [w, id, o])
  if (!o) return <NotHere title={t('That outfit is not here')}><LinkButton to="/planner">{t('Planner')}</LinkButton></NotHere>
  const up = (p: object) => db.outfits.update(id, { ...p, updatedAt: Date.now() }), gone = its.filter((i) => !w.garment.has(i.garmentId)), owned = ids.filter((i) => w.garment.has(i)), wears = w.t.wearEvents.filter((e) => e.outfitId === id)
  const file = async (type: 'image/png' | 'image/jpeg') => renderLay(layItems(w, ids, new Map(its.map((i) => [i.garmentId, i.canvas])), new Map(its.map((i) => [i.garmentId, i.snapshot]))), o.background ?? '#FCFBF9', o.texts, 1600, type)
  const share = async () => { const b = await file('image/jpeg'), f = new File([b], `${o.name}.jpg`, { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: o.name }).catch(() => {}); else { download(b, `${o.name}.jpg`); toast(t('This browser cannot share files, so it was downloaded.')) } }
  return <Page title={o.name} actions={<><IconButton label={t('Favourite')} on={!!o.favorite} onClick={() => void up({ favorite: !o.favorite })}><Heart size={20} strokeWidth={1.5} fill={o.favorite ? 'currentColor' : 'none'} /></IconButton><Button v="solid" onClick={() => void wear(owned, isoDate(), id)}><Check size={16} />{t('Wear today')}</Button></>}>
    <div className="grid gap-8 md:grid-cols-2 md:gap-14"><div><OutfitLay id={id} full /><div className="mt-4 flex flex-wrap gap-2"><LinkButton s="sm" to={`/studio/canvas/${id}`}><Pencil size={15} />{t('Edit')}</LinkButton><Button s="sm" v={o.want ? 'wine' : 'line'} aria-pressed={!!o.want} onClick={() => void setWant(w, owned, !o.want, id)}>{o.want && <Check size={14} />}{t('I want to wear it')}</Button><Button s="sm" onClick={async () => nav(`/studio/canvas/${await saveOutfit({ ...o, name: t('{x}, version {n}', { x: o.name.replace(/, (version|versión) \d+$/, ''), n: versions.length + 2 }), versionOf: o.versionOf ?? o.id, favorite: false }, its.map((i) => ({ garmentId: i.garmentId, canvas: i.canvas })))}`)}><Copy size={15} />{t('New version')}</Button><Button s="sm" onClick={async () => download(await file('image/png'), `${o.name}.png`)}><Download size={15} />PNG</Button><Button s="sm" onClick={async () => download(await file('image/jpeg'), `${o.name}.jpg`)}><Download size={15} />JPEG</Button><Button s="sm" onClick={() => void share()}><Share2 size={15} />{t('Share')}</Button><Button s="sm" onClick={async () => { const x = await deleteOutfit(id, o.name); nav('/planner'); toast(t('Moved to the bin'), { action: { label: t('Undo'), run: () => void restoreTrash(x) } }) }}><Trash2 size={15} />{t('Delete')}</Button></div></div>
      <div className="grid content-start gap-6">{o.explanation?.length ? <ul className="space-y-1.5">{o.explanation.map((x) => <li key={x}>{x}</li>)}</ul> : null}{gone.length > 0 && <Note>{t('No longer in your closet: {x}.', { x: gone.map((g) => g.snapshot.name).join(', ') })}</Note>}<Rail ids={ids} /><TextField label={t('Name')} value={o.name} onChange={(v) => void up({ name: v })} /><SelectField label={t('Occasion')} empty={t('Not set')} value={o.occasion} onChange={(v) => void up({ occasion: v || undefined })} options={OCCASIONS.map((x) => [x, t(x)])} /><Rating label={t('Overall rating')} value={o.rating} onChange={(v) => void up({ rating: v })} /><TextField area label={t('Notes')} value={o.notes} onChange={(v) => void up({ notes: v })} />
        {w.t.labels.length > 0 && <Chips label={t('Labels')} options={w.t.labels.map((l) => [l.id, l.name, l.color])} value={[...w.labelsOf(id)]} onChange={(v) => void setLabels('outfit', id, v)} />}{oc.length > 0 && <Chips label={t('Collections')} options={oc.map((c) => [c.id, c.name])} value={oc.filter((c) => c.outfitIds.includes(id)).map((c) => c.id)} onChange={(v) => { for (const c of oc) void db.outfitCollections.update(c.id, { outfitIds: v.includes(c.id) ? [...new Set([...c.outfitIds, id])] : c.outfitIds.filter((x) => x !== id) }) }} />}
        <p className="text-muted">{wears.length ? t('Worn on {d}', { d: wears.slice(0, 5).map((e) => day(e.date)).join(', ') }) : t('Not worn yet')}</p>
        <Button className="justify-self-start" s="sm" onClick={async () => { const subs = owned.map((i) => w.garment.get(i)!).filter((g) => ['top', 'midlayer', 'bottom', 'fullbody', 'outer', 'shoes'].includes(w.slot(g)) && g.subcategoryId).map((g) => g.subcategoryId!); await db.formulas.add({ ...stamp(), name: subs.map((s) => t(w.subcategory.get(s)!.name)).join(' + '), subcategoryIds: subs }); toast(t('Formula saved'), { action: { label: t('Open'), run: () => nav('/studio/formulas') } }) }}>{t('Save as a formula')}</Button>
        {versions.length > 0 && <div><p className="mb-2 text-[13px] text-muted">{t('Other versions')}</p><div className="flex gap-3">{versions.map((v) => <button key={v.id} type="button" aria-label={v.name} className="w-24" onClick={() => nav(`/studio/outfits/${v.id}`)}><OutfitLay id={v.id} /></button>)}</div></div>}</div></div>
    {backend && <div className="mt-12"><AiVisual ids={owned} outfitId={id} /></div>}</Page>
}
