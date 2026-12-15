import { useEffect, useMemo, useRef, useState } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { Bookmark, Check, Heart, RefreshCw, SkipForward, ThumbsDown, ThumbsUp, Undo2 } from 'lucide-react'
import { db } from '@/db/db'
import { suggest, weatherRequest, type Suggestion } from '@/lib/engine'
import type { Verdict } from '@/db/types'
import { feedback, outfitName, saveSuggestion, useWeather, wear } from '@/state/actions'
import { toast } from '@/state/app'
import { useW } from '@/state/data'
import { t, tr } from '@/i18n'
import { Empty, IconButton, LinkButton, Page } from '@/ui/kit'
import { FlatLay } from '@/ui/media'
import { StudioTabs } from './studio'
import { FeedbackSheet } from './outfitcard'
export function Swipe() {
  const w = useW(), { today } = useWeather(), wr = useRef(w); wr.current = w; const [deck, setDeck] = useState<Suggestion[]>([]), [seen, setSeen] = useState<string[][]>([]), [hist, setHist] = useState<{ s: Suggestion; fb: string }[]>([]), [ask, setAsk] = useState<{ s: Suggestion; id: string; up: boolean }>(); const seed = useRef(Date.now() % 1e6), x = useMotionValue(0), rot = useTransform(x, [-260, 260], [-9, 9]), yes = useTransform(x, [30, 120], [0, 1]), no = useTransform(x, [-120, -30], [1, 0])
  const draw = (extra: object = {}, avoid = seen) => suggest(wr.current, { count: 6, seed: ++seed.current, mode: seed.current % 4 === 0 ? 'explore' : 'balanced', ...weatherRequest(today), avoidCombos: avoid, ...extra }).outfits
  useEffect(() => { if (deck.length < 2) { const have = new Set(deck.map((d) => d.signature)); const n = draw({}, [...seen, ...deck.map((d) => d.ids)]).filter((o) => !have.has(o.signature)); if (n.length) setDeck((d) => [...d, ...n]) } }, [deck.length, w.t.garments.length]) // eslint-disable-line
  const s = deck[0]; const reasons = useMemo(() => s?.reasons.slice(0, 2).map(tr).join(' '), [s])
  const next = () => { if (!s) return; setSeen((a) => [...a, s.ids].slice(-120)); setDeck((d) => d.slice(1)); x.set(0) }
  const vote = async (v: Verdict) => { if (!s || ask) return; const cur = s; if (v !== 'skip') await animate(x, v === 'dislike' ? -520 : 520, { duration: 0.22 }); const id = await feedback(w, cur.ids, v, { origin: 'swipe' }); setHist((h) => [...h, { s: cur, fb: id }].slice(-30)); next(); if (v === 'dislike' || v === 'love') setAsk({ s: cur, id, up: v === 'love' }) }
  const undo = async () => { const l = hist.at(-1); if (!l) return; await db.feedback.delete(l.fb); setHist(hist.slice(0, -1)); setSeen(seen.slice(0, -1)); setDeck([l.s, ...deck]); x.set(0) }
  const variation = () => { if (!s) return; const v = draw({ preferIds: s.ids, count: 3 }, [...seen, s.ids])[0]; if (v) setDeck((d) => [v, ...d.slice(1)]) }
  const save = async () => { if (s) { await saveSuggestion(w, s.ids, s); toast(t('Outfit saved')) } }
  useEffect(() => { const k = (e: KeyboardEvent) => { if (ask || (e.target as HTMLElement).closest('input,textarea,select,dialog') || e.metaKey || e.ctrlKey) return; const m: Record<string, () => void> = { ArrowRight: () => void vote('like'), ArrowLeft: () => void vote('dislike'), ArrowUp: () => void vote('love'), ArrowDown: () => void vote('skip'), s: () => void save(), v: variation, z: () => void undo(), w: () => s && void wear(s.ids) }; if (m[e.key]) { e.preventDefault(); m[e.key]() } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) })
  return <Page title={t('Discover')}><StudioTabs />{!s ? <Empty title={t('No new combinations right now')} actions={<LinkButton v="solid" to="/add">{t('Add garments')}</LinkButton>}>{t('With more pieces available there will be more to choose from.')}</Empty> : <div className="mx-auto max-w-[460px]">
    <div className="relative"><motion.div key={s.signature} drag="x" dragSnapToOrigin dragConstraints={{ left: 0, right: 0 }} dragElastic={0.9} style={{ x, rotate: rot }} onDragEnd={(_, i) => { if (i.offset.x > 110) void vote('like'); else if (i.offset.x < -110) void vote('dislike') }} className="relative cursor-grab touch-pan-y active:cursor-grabbing"><FlatLay ids={s.ids} full /><motion.span style={{ opacity: yes }} className="absolute left-4 top-4 bg-ink px-3 py-1 text-warm">{t('I like it')}</motion.span><motion.span style={{ opacity: no }} className="absolute right-4 top-4 bg-wine px-3 py-1 text-warm">{t('Not for me')}</motion.span></motion.div></div>
    <div className="mt-4 min-h-[86px]"><h2>{outfitName(w, s.ids)}</h2><p className="mt-1 text-muted">{reasons}</p></div>
    <div className="mt-3 flex items-center justify-center gap-2"><IconButton label={`${t('Undo')} (Z)`} disabled={!hist.length} onClick={() => void undo()}><Undo2 size={19} strokeWidth={1.5} /></IconButton><IconButton label={`${t('Not for me')} (←)`} className="!size-14 border border-char/60" onClick={() => void vote('dislike')}><ThumbsDown size={21} strokeWidth={1.5} /></IconButton><IconButton label={`${t('I love it')} (↑)`} className="!size-14 bg-wine text-warm hover:!bg-[#44242c]" onClick={() => void vote('love')}><Heart size={21} strokeWidth={1.5} /></IconButton><IconButton label={`${t('I like it')} (→)`} className="!size-14 border border-char/60" onClick={() => void vote('like')}><ThumbsUp size={21} strokeWidth={1.5} /></IconButton><IconButton label={`${t('Skip')} (↓)`} onClick={() => void vote('skip')}><SkipForward size={19} strokeWidth={1.5} /></IconButton></div>
    <div className="mt-2 flex justify-center gap-1"><IconButton label={`${t('Save')} (S)`} onClick={() => void save()}><Bookmark size={18} strokeWidth={1.5} /></IconButton><IconButton label={`${t('Wear today')} (W)`} onClick={() => void wear(s.ids)}><Check size={18} strokeWidth={1.5} /></IconButton><IconButton label={`${t('A variation')} (V)`} onClick={variation}><RefreshCw size={18} strokeWidth={1.5} /></IconButton></div></div>}
    {ask && <FeedbackSheet open ids={ask.s.ids} positive={ask.up} onClose={() => setAsk(undefined)} onDone={async (r, g) => { await db.feedback.update(ask.id, ask.up ? { liked: r } : { reasons: r, dislikedGarmentId: g }); setAsk(undefined) }} />}</Page>
}
