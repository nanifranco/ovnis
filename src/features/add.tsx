import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Camera, Check, Images, PencilLine, TriangleAlert } from 'lucide-react'
import { db } from '@/db/db'
import { createGarment, updateGarment } from '@/db/repo'
import type { Garment } from '@/db/types'
import { addGarmentImage, compose, segment, toBlob } from '@/lib/image'
import { hamming, QUICK } from '@/lib/imaging'
import { subsIn } from '@/lib/nlp'
import { colorFields } from '@/lib/garmentcolor'
import { SampleBar } from './samplebar'
import { queueRemake, useRemake } from '@/ai/remake'
import { useHealth } from '@/state/actions'
import { useW } from '@/state/data'
import { t } from '@/i18n'
import { Button, cx, Field, FilePick, Input, LinkButton, Note, Page, Seg, Toggle } from '@/ui/kit'
import { GarmentImg } from '@/ui/media'
import { TypeField } from './garmentform'
import { imageMessage } from './garment'

interface Job { key: string; name: string; state: 'waiting' | 'saving' | 'cutting' | 'done' | 'failed'; id?: string; note?: string; review?: string[]; dupe?: string }
const clean = (f: string) => { const s = f.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(); return /^(img|dsc|image|photo|foto|screenshot|captura|whatsapp|pxl|\d)/i.test(s) ? '' : s.charAt(0).toUpperCase() + s.slice(1) }
export const wordsToFields = (name: string, w: ReturnType<typeof useW>): Partial<Garment> => { const s = subsIn(name)[0]; return s ? { subcategoryId: s, categoryId: w.subcategory.get(s)?.categoryId } : {} }
export function Add() {
  const w = useW(), nav = useNavigate(), [sp] = useSearchParams(), h = useHealth(), ai = !!h?.capabilities.image, hr = useRef(h), [redo, setRedo] = useState(true), [quality, setQuality] = useState<'best' | 'fast'>('best'), opt = useRef({ redo, quality }), q0 = useRemake(); hr.current = h; opt.current = { redo, quality }
  const [jobs, setJobs] = useState<Job[]>([]), [cut, setCut] = useState(true), [over, setOver] = useState(false), [name, setName] = useState(''), [type, setType] = useState<{ subcategoryId?: string; categoryId?: string }>({})
  const q = useRef<{ job: Job; file: File }[]>([]), run = useRef(false), wr = useRef(w); wr.current = w
  const up = (k: string, p: Partial<Job>) => setJobs((j) => j.map((x) => (x.key === k ? { ...x, ...p } : x)))
  const pump = async () => {
    if (run.current) return; run.current = true
    while (q.current.length) {
      const { job, file } = q.current.shift()!; let id: string | undefined
      try {
        up(job.key, { state: 'saving' }); const nm = clean(file.name); id = await createGarment({ name: nm || t('New piece'), currency: wr.current.t.settings.currency, ...wordsToFields(nm, wr.current) }); const orig = await addGarmentImage(id, file, 'original', { keepFull: wr.current.t.settings.keepFullOriginals }); up(job.key, { id, name: nm || t('New piece') })
        const saved = await db.garments.get(id); const twin = saved?.phash && (await db.garments.filter((g) => g.id !== id && !!g.phash && g.status !== 'archived' && hamming(g.phash, saved.phash!) <= 4).first())
        if (cut) { up(job.key, { state: 'cutting' }); try { const s = await segment(file); const c = compose(s, QUICK); await updateGarment(id, colorFields(c)); if (!s.review.includes('almost_nothing')) await addGarmentImage(id, await toBlob(c, 'image/webp', 0.92), 'cutout', { source: 'local', sourceImageId: orig.id, params: { ...QUICK }, review: s.review, prefer: true }); up(job.key, { state: 'done', review: s.review }) } catch { up(job.key, { state: 'done', note: t('The photo is saved, but its background could not be removed here. You can try again from the piece.') }) } } else up(job.key, { state: 'done' })
        if (hr.current?.capabilities.image && opt.current.redo) void queueRemake([id], hr.current, { quality: opt.current.quality })
        const d2 = await db.garments.get(id); const tw = twin || (d2?.phash && (await db.garments.filter((g) => g.id !== id && !!g.phash && g.status !== 'archived' && g.subcategoryId === d2.subcategoryId && hamming(g.phash, d2.phash!) <= 3).first())); if (tw) up(job.key, { dupe: tw.name })
      } catch (e) { if (id) await db.garments.delete(id); up(job.key, { id: undefined, state: 'failed', note: imageMessage(e) }) }
    } run.current = false
  }
  const add = (files: File[]) => { const n = files.map((file) => ({ file, job: { key: crypto.randomUUID(), name: file.name, state: 'waiting' } as Job })); setJobs((j) => [...j, ...n.map((x) => x.job)]); q.current.push(...n); void pump() }
  useEffect(() => { const p = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith('image/')); if (f.length) add(f) }; addEventListener('paste', p); return () => removeEventListener('paste', p) }) // eslint-disable-line
  const manual = async () => { const id = await createGarment({ name: name.trim(), currency: w.t.settings.currency, ...wordsToFields(name, w), ...(type.subcategoryId ? type : {}) }); nav(`/closet/${id}/edit`) }
  const done = jobs.filter((j) => j.state === 'done'), pend = jobs.some((j) => !['done', 'failed'].includes(j.state))
  return <Page title={t('Add garments')}>
    <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]) }} className={cx('border border-dashed px-6 py-10 transition-colors md:py-14', over ? 'border-ink bg-sand/60' : 'border-taupe bg-warm')}>
      <h2 className="max-w-[20ch]">{t('Drop photos here, paste them, or choose them')}</h2><p className="mt-2 max-w-[56ch] text-muted">{t('One piece per photo. Spread it flat or hang it, with a background that contrasts with the fabric.')}</p>
      <div className="mt-6 flex flex-wrap gap-2"><FilePick v="solid" multiple onFiles={add}><Images size={17} />{t('Choose photos')}</FilePick><FilePick capture onFiles={add}><Camera size={17} />{t('Take a photo')}</FilePick></div>{ai ? <div className="mt-5"><Toggle label={t('Redo each piece with AI')} hint={t('It studies your photo and makes the same garment again as a shop photo. Your original is always kept.')} checked={redo} onChange={setRedo} />{redo && h?.free.image && <div className="mt-2"><Seg label={t('Quality')} value={quality} onChange={setQuality} options={[['best', t('More faithful')], ['fast', t('Faster')]]} /><p className="mt-2 text-[13px] text-muted">{t(quality === 'best' ? 'Around 5 pieces a day for free. The rest continue tomorrow by themselves.' : 'Around 35 pieces a day for free, with less detail.')}</p></div>}</div> : <div className="mt-4"><Toggle label={t('Remove the background on this device')} hint={t('Nothing is uploaded. The first time downloads a 20 MB model, then it works offline.')} checked={cut} onChange={setCut} /></div>}</div>
    {!ai && <section className="mt-5 flex flex-wrap items-center justify-between gap-4 border-l-2 border-wine bg-warm px-5 py-4"><div className="max-w-[56ch]"><h3>{t('Want AI to redo your clothes like a shop photo?')}</h3><p className="mt-1 text-[14px] text-muted">{t('It is free and needs no card. You connect it once, in about five minutes.')}</p></div><LinkButton to="/settings?s=ai" v="solid">{t('Connect free AI')}</LinkButton></section>}
    {q0.stopped === 'quota' && w.t.garments.some((g) => g.remake === 'pending') && <div className="mt-5"><Note>{t('The free allowance for today is used up. It continues by itself tomorrow.')}</Note></div>}
    <SampleBar />
    {jobs.length > 0 && <section className="mt-9" aria-live="polite"><div className="mb-3 flex items-end justify-between gap-4"><h2>{t('{n} of {m} ready', { n: done.length, m: jobs.length })}</h2>{!pend && done.length > 0 && <LinkButton v="solid" to={done.length === 1 ? `/closet/${done[0].id}/edit` : '/closet'}>{t(done.length === 1 ? 'Add its details' : 'See them in the closet')}</LinkButton>}</div>
      <ul className="divide-y divide-line border-y border-line">{jobs.map((j) => { const g = j.id ? w.garment.get(j.id) : undefined; return <li key={j.key} className="flex flex-wrap items-center gap-4 py-3">{g ? <GarmentImg g={g} className="h-20 w-16 shrink-0 bg-warm" /> : <div className={cx('h-20 w-16 shrink-0', j.state === 'failed' ? 'bg-sand' : 'skeleton')} />}<div className="min-w-0 flex-1 basis-52">{g ? <QuickRow g={g} /> : <span className="block truncate">{j.name}</span>}{j.note && <p className="mt-1 text-[13px] text-wine">{j.note}</p>}{j.dupe && <p className="mt-1 text-[13px] text-wine">{t('Looks like “{x}”, already in your closet.', { x: j.dupe })}</p>}{!!j.review?.length && <p className="mt-1 text-[13px] text-muted">{j.review.map((r) => t('review.' + r)).join(' ')}</p>}</div><span className="flex w-32 items-center gap-2 text-[13px] text-muted">{j.state === 'done' ? <Check size={15} /> : j.state === 'failed' ? <TriangleAlert size={15} /> : null}{t(g && q0.now === g.id ? (q0.step === 'look' ? 'Studying the photo…' : 'Redoing it…') : g?.remake === 'pending' ? 'Waiting for AI' : g?.remake === 'failed' ? 'Could not redo it' : 'job.' + j.state)}</span>{g && <LinkButton s="sm" to={`/closet/${g.id}/edit?next=/add`}>{t('Details')}</LinkButton>}</li> })}</ul></section>}
    <div className="mt-12 max-w-[560px]"><form onSubmit={(e) => { e.preventDefault(); if (name.trim()) void manual() }}><h2 className="mb-4">{t('Without a photo')}</h2><div className="grid gap-4"><Field label={t('Name')}>{(id) => <Input id={id} value={name} autoFocus={sp.get('m') === '1'} placeholder={t('Navy wool blazer')} onChange={(e) => { setName(e.target.value); const s = wordsToFields(e.target.value, w); if (s.subcategoryId) setType(s) }} />}</Field><TypeField g={type} set={(p) => setType({ subcategoryId: p.subcategoryId, categoryId: p.categoryId })} /><Button type="submit" disabled={!name.trim()} className="justify-self-start"><PencilLine size={16} />{t('Create piece')}</Button></div></form></div>
  </Page>
}
function QuickRow({ g }: { g: Garment }) { const [n, set] = useState(g.name); useEffect(() => set(g.name), [g.name]); return <div className="grid gap-2 sm:grid-cols-2"><input aria-label={t('Name')} className="field" value={n} onChange={(e) => set(e.target.value)} onFocus={(e) => n === t('New piece') && e.target.select()} onBlur={() => n.trim() && n !== g.name && void updateGarment(g.id, { name: n.trim() })} /><QuickType g={g} /></div> }
function QuickType({ g }: { g: Garment }) { const w = useW(); return <select aria-label={t('Type')} className="field" value={g.subcategoryId ?? ''} onChange={(e) => void updateGarment(g.id, { subcategoryId: e.target.value || undefined, categoryId: w.subcategory.get(e.target.value)?.categoryId })}><option value="">{t('Choose a type')}</option>{w.t.categories.map((c) => <optgroup key={c.id} label={t(c.name)}>{w.t.subcategories.filter((s) => s.categoryId === c.id).map((s) => <option key={s.id} value={s.id}>{t(s.name)}</option>)}</optgroup>)}</select> }
