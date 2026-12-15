import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Camera, Check, Images, Link2, PencilLine, TriangleAlert } from 'lucide-react'
import { db } from '@/db/db'
import { createGarment, updateGarment } from '@/db/repo'
import type { Garment } from '@/db/types'
import { addGarmentImage, compose, dataURLtoBlob, readColors, segment, toBlob } from '@/lib/image'
import { hamming, QUICK } from '@/lib/imaging'
import { subsIn } from '@/lib/nlp'
import { undertoneOf, familyOf, chroma, lightness } from '@/lib/color'
import { call } from '@/ai/client'
import { imageResult, pageResult } from '@/ai/schemas'
import { aiMessage } from '@/state/actions'
import { useW } from '@/state/data'
import { toast } from '@/state/app'
import { t } from '@/i18n'
import { Button, cx, Field, FilePick, Input, LinkButton, Note, Page, Toggle } from '@/ui/kit'
import { GarmentImg } from '@/ui/media'
import { TypeField } from './garmentform'
import { imageMessage } from './garment'

interface Job { key: string; name: string; state: 'waiting' | 'saving' | 'cutting' | 'done' | 'failed'; id?: string; note?: string; review?: string[]; dupe?: string }
const clean = (f: string) => { const s = f.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(); return /^(img|dsc|image|photo|foto|screenshot|captura|whatsapp|pxl|\d)/i.test(s) ? '' : s.charAt(0).toUpperCase() + s.slice(1) }
export const wordsToFields = (name: string, w: ReturnType<typeof useW>): Partial<Garment> => { const s = subsIn(name)[0]; return s ? { subcategoryId: s, categoryId: w.subcategory.get(s)?.categoryId } : {} }
/** Fields measured from the cut-out itself: no model involved. */
export const colorFields = (c: HTMLCanvasElement): Partial<Garment> => { const r = readColors(c); return r.primary ? { primaryColor: r.primary, secondaryColors: r.secondary, undertone: undertoneOf(r.primary), colorFamily: familyOf(r.primary), saturation: Math.round(chroma(r.primary)), brightness: Math.round(lightness(r.primary)), ...(r.pattern ? { pattern: r.pattern, ...(r.pattern === 'other' ? { unconfirmed: ['pattern'] } : {}) } : {}) } : {} }
export function Add() {
  const w = useW(), nav = useNavigate(), [sp] = useSearchParams(); const [jobs, setJobs] = useState<Job[]>([]), [cut, setCut] = useState(true), [over, setOver] = useState(false), [name, setName] = useState(''), [type, setType] = useState<{ subcategoryId?: string; categoryId?: string }>({}), [url, setUrl] = useState(''), [busy, setBusy] = useState(false)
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
        const d2 = await db.garments.get(id); const tw = twin || (d2?.phash && (await db.garments.filter((g) => g.id !== id && !!g.phash && g.status !== 'archived' && g.subcategoryId === d2.subcategoryId && hamming(g.phash, d2.phash!) <= 3).first())); if (tw) up(job.key, { dupe: tw.name })
      } catch (e) { if (id) await db.garments.delete(id); up(job.key, { id: undefined, state: 'failed', note: imageMessage(e) }) }
    } run.current = false
  }
  const add = (files: File[]) => { const n = files.map((file) => ({ file, job: { key: crypto.randomUUID(), name: file.name, state: 'waiting' } as Job })); setJobs((j) => [...j, ...n.map((x) => x.job)]); q.current.push(...n); void pump() }
  useEffect(() => { const p = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith('image/')); if (f.length) add(f) }; addEventListener('paste', p); return () => removeEventListener('paste', p) }) // eslint-disable-line
  const manual = async () => { const id = await createGarment({ name: name.trim(), currency: w.t.settings.currency, ...wordsToFields(name, w), ...(type.subcategoryId ? type : {}) }); nav(`/closet/${id}/edit`) }
  const fromUrl = async () => { setBusy(true); try { new URL(url); const p = await call('/v1/fetch-page', pageResult, { url }); const id = await createGarment({ name: p.name?.slice(0, 120) || new URL(url).hostname, brand: p.brand ?? undefined, price: p.price ?? undefined, currency: p.currency ?? w.t.settings.currency, url, reference: p.reference ?? undefined, material: p.material ?? undefined, ...wordsToFields(p.name ?? '', w), unconfirmed: ['name', ...(p.brand ? ['brand'] : []), ...(p.price ? ['price'] : [])] }); if (p.image) try { const r = await call('/v1/fetch-image', imageResult, { url: p.image }); await addGarmentImage(id, await dataURLtoBlob(r.image), 'original') } catch { toast(t('The page was read, but its picture could not be downloaded.')) } nav(`/closet/${id}/edit`) } catch (e) { toast(e instanceof TypeError ? t('That is not a valid link.') : aiMessage(e), { tone: 'error' }) } setBusy(false) }
  const done = jobs.filter((j) => j.state === 'done'), pend = jobs.some((j) => !['done', 'failed'].includes(j.state)); const can = !!w.t.settings.backendUrl && !w.t.settings.localOnly
  return <Page title={t('Add garments')}>
    <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]) }} className={cx('border border-dashed px-6 py-10 transition-colors md:py-14', over ? 'border-ink bg-sand/60' : 'border-taupe bg-warm')}>
      <h2 className="max-w-[20ch]">{t('Drop photos here, paste them, or choose them')}</h2><p className="mt-2 max-w-[56ch] text-muted">{t('One piece per photo. Spread it flat or hang it, with a background that contrasts with the fabric.')}</p>
      <div className="mt-6 flex flex-wrap gap-2"><FilePick v="solid" multiple onFiles={add}><Images size={17} />{t('Choose photos')}</FilePick><FilePick capture onFiles={add}><Camera size={17} />{t('Take a photo')}</FilePick></div><div className="mt-4"><Toggle label={t('Remove the background on this device')} hint={t('Nothing is uploaded. The first time downloads a 20 MB model, then it works offline.')} checked={cut} onChange={setCut} /></div></div>
    {jobs.length > 0 && <section className="mt-9" aria-live="polite"><div className="mb-3 flex items-end justify-between gap-4"><h2>{t('{n} of {m} ready', { n: done.length, m: jobs.length })}</h2>{!pend && done.length > 0 && <LinkButton v="solid" to={done.length === 1 ? `/closet/${done[0].id}/edit` : '/closet'}>{t(done.length === 1 ? 'Add its details' : 'See them in the closet')}</LinkButton>}</div>
      <ul className="divide-y divide-line border-y border-line">{jobs.map((j) => { const g = j.id ? w.garment.get(j.id) : undefined; return <li key={j.key} className="flex flex-wrap items-center gap-4 py-3">{g ? <GarmentImg g={g} className="h-20 w-16 shrink-0 bg-warm" /> : <div className={cx('h-20 w-16 shrink-0', j.state === 'failed' ? 'bg-sand' : 'skeleton')} />}<div className="min-w-0 flex-1 basis-52">{g ? <QuickRow g={g} /> : <span className="block truncate">{j.name}</span>}{j.note && <p className="mt-1 text-[13px] text-wine">{j.note}</p>}{j.dupe && <p className="mt-1 text-[13px] text-wine">{t('Looks like “{x}”, already in your closet.', { x: j.dupe })}</p>}{!!j.review?.length && <p className="mt-1 text-[13px] text-muted">{j.review.map((r) => t('review.' + r)).join(' ')}</p>}</div><span className="flex w-32 items-center gap-2 text-[13px] text-muted">{j.state === 'done' ? <Check size={15} /> : j.state === 'failed' ? <TriangleAlert size={15} /> : null}{t('job.' + j.state)}</span>{g && <LinkButton s="sm" to={`/closet/${g.id}/edit?next=/add`}>{t('Details')}</LinkButton>}</li> })}</ul></section>}
    <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-16"><form onSubmit={(e) => { e.preventDefault(); if (name.trim()) void manual() }}><h2 className="mb-4">{t('Without a photo')}</h2><div className="grid gap-4"><Field label={t('Name')}>{(id) => <Input id={id} value={name} autoFocus={sp.get('m') === '1'} placeholder={t('Navy wool blazer')} onChange={(e) => { setName(e.target.value); const s = wordsToFields(e.target.value, w); if (s.subcategoryId) setType(s) }} />}</Field><TypeField g={type} set={(p) => setType({ subcategoryId: p.subcategoryId, categoryId: p.categoryId })} /><Button type="submit" disabled={!name.trim()} className="justify-self-start"><PencilLine size={16} />{t('Create piece')}</Button></div></form>
      <form onSubmit={(e) => { e.preventDefault(); void fromUrl() }}><h2 className="mb-4">{t('From a product page')}</h2><Field label={t('Product link')}>{(id) => <Input id={id} type="url" value={url} disabled={!can} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />}</Field><Button type="submit" className="mt-4" disabled={!can || !url || busy}><Link2 size={16} />{t(busy ? 'Reading the page…' : 'Import')}</Button>{!can && <div className="mt-4"><Note>{t('Shops do not let a web page read theirs directly, so this needs your own backend.')} <LinkButton to="/settings?s=ai" v="quiet" s="sm">{t('Set it up')}</LinkButton> {t('Meanwhile, a screenshot of the product works with “Choose photos”.')}</Note></div>}</form></div>
  </Page>
}
function QuickRow({ g }: { g: Garment }) { const [n, set] = useState(g.name); return <div className="grid gap-2 sm:grid-cols-2"><input aria-label={t('Name')} className="field" value={n} onChange={(e) => set(e.target.value)} onFocus={(e) => n === t('New piece') && e.target.select()} onBlur={() => n.trim() && n !== g.name && void updateGarment(g.id, { name: n.trim() })} /><QuickType g={g} /></div> }
function QuickType({ g }: { g: Garment }) { const w = useW(); return <select aria-label={t('Type')} className="field" value={g.subcategoryId ?? ''} onChange={(e) => void updateGarment(g.id, { subcategoryId: e.target.value || undefined, categoryId: w.subcategory.get(e.target.value)?.categoryId })}><option value="">{t('Choose a type')}</option>{w.t.categories.map((c) => <optgroup key={c.id} label={t(c.name)}>{w.t.subcategories.filter((s) => s.categoryId === c.id).map((s) => <option key={s.id} value={s.id}>{t(s.name)}</option>)}</optgroup>)}</select> }
