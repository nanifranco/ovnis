import { useState } from 'react'
import { Bookmark, CalendarPlus, Check, Lock, LockOpen, Pencil, RefreshCw, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { alternatives, type Request, type Suggestion } from '@/lib/engine'
import { DISLIKE_REASONS, LIKE_REASONS } from '@/lib/learning'
import { feedback, outfitName, saveSuggestion, schedule, wear } from '@/state/actions'
import { toast } from '@/state/app'
import { useAdvanced, useW } from '@/state/data'
import { addDays, isoDate } from '@/lib/id'
import { t, tr } from '@/i18n'
import { Button, Chip, cx, Field, IconButton, Input, Sheet } from '@/ui/kit'
import { FlatLay, GarmentImg } from '@/ui/media'

export function ScheduleSheet({ ids, outfitId, open, onClose }: { ids: string[]; outfitId?: string; open: boolean; onClose: () => void }) { const w = useW(); const [d, set] = useState(addDays(isoDate(), 1)); return <Sheet open={open} onClose={onClose} title={t('Schedule outfit')} footer={<Button v="solid" disabled={!d} onClick={async () => { await schedule(w, ids, d, { outfitId }); toast(t('Outfit scheduled')); onClose() }}>{t('Schedule')}</Button>}><Field label={t('Date')}>{(id) => <Input id={id} type="date" value={d} onChange={(e) => set(e.target.value)} />}</Field></Sheet> }
export function FeedbackSheet({ open, onClose, ids, positive, onDone }: { open: boolean; onClose: () => void; ids: string[]; positive: boolean; onDone: (reasons: string[], garment?: string) => void }) {
  const w = useW(); const [r, set] = useState<string[]>([]), [g, setG] = useState<string>(); const done = () => { onDone(r, g); set([]); setG(undefined) }
  return <Sheet open={open} onClose={() => { set([]); setG(undefined); onClose() }} title={t(positive ? 'What did you like?' : 'What did not work?')} footer={<Button v="solid" onClick={done}>{t(r.length ? 'Save feedback' : 'Skip the details')}</Button>}><div className="flex flex-wrap gap-2">{(positive ? LIKE_REASONS : DISLIKE_REASONS).map((x) => <Chip key={x} on={r.includes(x)} onClick={() => set(r.includes(x) ? r.filter((y) => y !== x) : [...r, x])}>{t(x)}</Chip>)}</div>
    {(r.includes('I dislike one garment') || r.includes('One piece in particular')) && <div className="mt-5"><p className="mb-2 text-[13px] text-muted">{t('Which one?')}</p><div className="grid grid-cols-4 gap-2">{ids.map((i) => w.garment.get(i)).filter(Boolean).map((x) => <button key={x!.id} type="button" aria-label={x!.name} aria-pressed={g === x!.id} onClick={() => setG(x!.id)} className={cx('border', g === x!.id ? 'border-ink' : 'border-transparent')}><GarmentImg g={x!} className="aspect-[4/5]" /></button>)}</div></div>}
    {!positive && <p className="mt-5 text-[13px] text-muted">{t('Unless you point at one garment, this only affects how these pieces are combined, not the pieces themselves.')}</p>}</Sheet>
}
export interface CardProps { s: Suggestion; request: Request; locked: string[]; onLock?: (id: string) => void; onChange: (ids: string[]) => void; saved?: { inspirationId?: string; source?: string } }
export function OutfitCard({ s, request, locked, onLock, onChange, saved }: CardProps) {
  const adv = useAdvanced()
  const w = useW(), nav = useNavigate(); const [swap, setSwap] = useState<string>(), [sch, setSch] = useState(false), [fb, setFb] = useState<'up' | 'down'>(), [why, setWhy] = useState(false); const alt = swap ? alternatives(w, s.ids, swap, request) : []
  const save = async () => { const id = await saveSuggestion(w, s.ids, s, saved ?? {}); toast(t('Outfit saved'), { action: { label: t('Open'), run: () => nav(`/studio/outfits/${id}`) } }) }
  return <article className="grid gap-5 border-b border-line pb-9 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-8">
    <FlatLay ids={s.ids} full className="w-full" />
    <div className="flex min-w-0 flex-col"><h2>{outfitName(w, s.ids)}</h2>
      <ul className="mt-3 space-y-1.5">{s.reasons.map((r, i) => <li key={i}>{tr(r)}</li>)}</ul>{!!s.tips.length && <p className="mt-3 text-muted">{s.tips.map(tr).join(' ')}</p>}
      <ul className="mt-5 divide-y divide-line border-y border-line">{s.ids.map((i) => w.garment.get(i)).filter(Boolean).map((g) => <li key={g!.id} className="flex items-center gap-3 py-1"><GarmentImg g={g!} className="h-12 w-10 shrink-0" /><span className="min-w-0 flex-1 truncate text-[14px]">{g!.name}</span>{onLock && <IconButton label={t(locked.includes(g!.id) ? 'Unlock {x}' : 'Keep {x}', { x: g!.name })} on={locked.includes(g!.id)} onClick={() => onLock(g!.id)}>{locked.includes(g!.id) ? <Lock size={16} /> : <LockOpen size={16} strokeWidth={1.4} />}</IconButton>}<IconButton label={t('Replace {x}', { x: g!.name })} disabled={locked.includes(g!.id)} onClick={() => setSwap(g!.id)}><RefreshCw size={16} strokeWidth={1.4} /></IconButton></li>)}</ul>
      {adv && <button type="button" className="mt-3 min-h-9 self-start text-[13px] underline decoration-taupe underline-offset-4" aria-expanded={why} onClick={() => setWhy(!why)}>{t('How this was scored')}</button>}
      {why && <div className="mt-2 grid gap-1.5 text-[13px]">{s.parts.map((p) => <div key={p.key} className="grid grid-cols-[110px_1fr_40px] items-center gap-3"><span>{t('score.' + p.key)}</span><span className="h-1 bg-sand"><i className="block h-full bg-char" style={{ width: `${p.score * 100}%` }} /></span><span className="text-right text-muted">×{p.weight.toFixed(1)}</span></div>)}<p className="text-muted">{t('A weighted guide to compare outfits, not a measurement of taste.')}</p></div>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5"><Button v="solid" s="sm" onClick={() => void wear(s.ids)}><Check size={15} />{t('Wear today')}</Button><Button s="sm" onClick={save}><Bookmark size={15} />{t('Save')}</Button><IconButton label={t('Schedule outfit')} onClick={() => setSch(true)}><CalendarPlus size={18} strokeWidth={1.5} /></IconButton><IconButton label={t('Edit on the canvas')} onClick={() => nav(`/studio/canvas?ids=${s.ids.join(',')}`)}><Pencil size={17} strokeWidth={1.5} /></IconButton><IconButton label={t('I like it')} onClick={() => setFb('up')}><ThumbsUp size={17} strokeWidth={1.5} /></IconButton><IconButton label={t('Not for me')} onClick={() => setFb('down')}><ThumbsDown size={17} strokeWidth={1.5} /></IconButton></div>
    </div>
    <ScheduleSheet ids={s.ids} open={sch} onClose={() => setSch(false)} /><FeedbackSheet open={!!fb} positive={fb === 'up'} ids={s.ids} onClose={() => setFb(undefined)} onDone={async (r, g) => { await feedback(w, s.ids, fb === 'up' ? 'like' : 'dislike', fb === 'up' ? { liked: r, occasion: request.occasion } : { reasons: r, dislikedGarmentId: g, occasion: request.occasion }); setFb(undefined); toast(t('Noted. Your next suggestions will take it into account.')) }} />
    <Sheet open={!!swap} onClose={() => setSwap(undefined)} title={t('Replace with')}>{alt.length ? <div className="grid grid-cols-3 gap-3">{alt.map((i) => w.garment.get(i)!).map((g) => <button key={g.id} type="button" className="text-left" onClick={() => { onChange(s.ids.map((x) => (x === swap ? g.id : x))); setSwap(undefined) }}><GarmentImg g={g} className="aspect-[4/5] bg-warm" /><span className="mt-1 block truncate text-[13px]">{g.name}</span></button>)}</div> : <p>{t('You have no other available piece for this spot.')}</p>}{swap && <Button className="mt-5" onClick={() => { onChange(s.ids.filter((x) => x !== swap)); setSwap(undefined) }}>{t('Remove it from the outfit')}</Button>}</Sheet>
  </article>
}
