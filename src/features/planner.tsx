import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Heart, Plus } from 'lucide-react'
import { db } from '@/db/db'
import { removeRows, restoreTrash } from '@/db/repo'
import { comboKey } from '@/lib/engine'
import type { Wardrobe } from '@/lib/wardrobe'
import { feedback, outfitName, setWant, wear } from '@/state/actions'
import { toast } from '@/state/app'
import { useW } from '@/state/data'
import { isoDate } from '@/lib/id'
import { day, t } from '@/i18n'
import { Button, Chip, cx, Empty, LinkButton, Page, Tabs } from '@/ui/kit'
import { FlatLay, OutfitLay } from '@/ui/media'
export const PlanTabs = () => <Tabs items={[['/planner', t('Outfits')]]} extra={[['/planner/trips', t('Trips')]]} />
export interface Look { key: string; ids: string[]; outfitId?: string; name: string; liked: boolean; want: boolean; worn?: string; at: number; feedback: string[] }
/** Every combination worth keeping: the saved ones and the ones that were liked, without repeats. */
export function looks(w: Wardrobe): Look[] {
  const m = new Map<string, Look>(), today = isoDate()
  for (const o of w.t.outfits) { const ids = w.itemsOf(o.id).map((i) => i.garmentId); if (!ids.length) continue; const key = comboKey(ids), was = m.get(key); const want = !!o.want || w.t.events.some((e) => e.outfitId === o.id && !e.worn && e.date >= today); if (was) { was.want ||= want; was.liked ||= !!o.favorite; continue } m.set(key, { key, ids, outfitId: o.id, name: o.name, liked: !!o.favorite, want, at: o.updatedAt, feedback: [] }) }
  const said = new Set<string>()
  for (const f of w.t.feedback) { // newest first: the last reaction to a combination is the one that counts
    const key = comboKey(f.garmentIds), up = f.verdict === 'love' || f.verdict === 'like', was = m.get(key); if (f.verdict === 'skip') continue
    if (!said.has(key)) { said.add(key); if (up) { if (was) was.liked = true; else if (f.garmentIds.every((g) => w.garment.has(g))) m.set(key, { key, ids: f.garmentIds, name: outfitName(w, f.garmentIds), liked: true, want: false, at: f.createdAt, feedback: [] }) } }
    if (up) m.get(key)?.feedback.push(f.id)
  }
  for (const e of w.t.wearEvents) { const l = m.get(comboKey(e.garmentIds)); if (l && (!l.worn || e.date > l.worn)) l.worn = e.date }
  return [...m.values()].sort((a, b) => Number(b.want) - Number(a.want) || b.at - a.at)
}
const SHOW = [['all', 'All'], ['want', 'I want to wear it'], ['liked', 'Liked'], ['worn', 'Already worn']] as const
export function Planner() {
  const w = useW(), nav = useNavigate(), [show, setShow] = useState<(typeof SHOW)[number][0]>('all'); const all = useMemo(() => looks(w), [w]); const test = { all: () => true, want: (l: Look) => l.want, liked: (l: Look) => l.liked, worn: (l: Look) => !!l.worn }, list = all.filter(test[show])
  const like = async (l: Look) => { if (!l.liked) { await feedback(w, l.ids, 'like'); if (l.outfitId) await db.outfits.update(l.outfitId, { favorite: true }); return } if (l.outfitId) await db.outfits.update(l.outfitId, { favorite: false }); if (l.feedback.length) { const x = await removeRows(l.name, { feedback: l.feedback }); if (!l.outfitId) toast(t('Removed from here'), { action: { label: t('Undo'), run: () => void restoreTrash(x) } }) } }
  return <Page title={t('Planner')} intro={t('The combinations you liked and the ones you want to wear.')} actions={<LinkButton v="solid" to="/studio/discover"><Plus size={16} />{t('Find more')}</LinkButton>}><PlanTabs />
    {!all.length ? <Empty title={t('The outfits you like will be here')} actions={<LinkButton v="solid" to="/studio/discover">{t('See outfits')}</LinkButton>}>{t('Give a heart or a thumbs up to a combination, or save it, and it appears here with its picture.')}</Empty> : <>
      <div className="scroll-x -mx-5 mb-7 gap-2 px-5 md:mx-0 md:px-0">{SHOW.map(([k, l]) => <Chip key={k} on={show === k} onClick={() => setShow(k)}>{t(l)} {all.filter(test[k]).length}</Chip>)}</div>
      {list.length ? <ul className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-3 md:gap-x-6 xl:grid-cols-4">{list.map((l) => <li key={l.key} className="min-w-0"><div className="relative"><button type="button" className="block w-full" aria-label={t('Open {x}', { x: l.name })} onClick={() => nav(l.outfitId ? `/studio/outfits/${l.outfitId}` : `/studio/canvas?ids=${l.ids.join(',')}`)}>{l.outfitId ? <OutfitLay id={l.outfitId} /> : <FlatLay ids={l.ids} />}</button><button type="button" aria-pressed={l.liked} aria-label={t(l.liked ? 'Remove the like from {x}' : 'I like {x}', { x: l.name })} onClick={() => void like(l)} className={cx('absolute right-0 top-0 z-10 grid size-11 place-items-center', l.liked && 'text-wine')}><Heart size={20} strokeWidth={1.5} fill={l.liked ? 'currentColor' : 'none'} /></button></div>
        <h3 className="mt-2 line-clamp-2 !text-[1.05rem]">{l.name}</h3>{l.worn && <p className="text-[13px] text-muted">{t('Last worn {d}', { d: day(l.worn) })}</p>}
        <div className="mt-2 grid gap-1.5"><Button s="sm" v={l.want ? 'wine' : 'line'} aria-pressed={l.want} onClick={() => void setWant(w, l.ids, !l.want, l.outfitId)}>{l.want && <Check size={14} />}{t('I want to wear it')}</Button>{l.want && <Button s="sm" v="quiet" onClick={async () => { await wear(l.ids.filter((g) => w.garment.has(g)), isoDate(), l.outfitId); await setWant(w, l.ids, false, l.outfitId, true) }}>{t('I wore it today')}</Button>}</div></li>)}</ul> : <p className="text-muted">{t('Nothing here yet.')}</p>}</>}</Page>
}
