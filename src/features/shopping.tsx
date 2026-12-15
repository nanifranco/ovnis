import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Slot } from '@/db/types'
import { asGarment, forYou, type Match, type Want } from '@/lib/shopping'
import { colorsIn, subsIn } from '@/lib/nlp'
import { useWeather } from '@/state/actions'
import { useW } from '@/state/data'
import { t } from '@/i18n'
import { Button, Chip, Input, Page } from '@/ui/kit'
import { autoLayout, FlatLay, layItems } from '@/ui/media'
import { Shape } from '@/ui/shape'
const STORES: [string, (q: string) => string][] = [['Google Shopping', (q) => `https://www.google.com/search?tbm=shop&q=${q}`], ['Zara', (q) => `https://www.zara.com/mx/es/search?searchTerm=${q}`], ['Pinterest', (q) => `https://www.pinterest.com/search/pins/?q=${q}`]]
const KINDS: [string, Slot[]][] = [['All', []], ['Tops', ['top', 'midlayer']], ['Bottoms', ['bottom']], ['Dresses', ['fullbody']], ['Outerwear', ['outer']], ['Shoes', ['shoes']], ['Accessories', ['bag', 'belt', 'scarf', 'jewelry', 'headwear', 'eyewear']]]
const Stores = ({ words }: { words: string }) => { const q = encodeURIComponent(t('{x} for women', { x: words.toLowerCase() })); return <>{STORES.map(([s, u]) => <a key={s} className="inline-flex min-h-9 items-center underline underline-offset-4" href={u(q)} target="_blank" rel="noreferrer">{s}</a>)}</> }
/** The idea, drawn, next to the clothes it would be worn with. */
function Picture({ p }: { p: Match }) {
  const w = useW(); const s = w.slot(p.garment); if (!p.example || !(p.core || s === 'outer' || s === 'midlayer')) return <div className="grid aspect-[4/5] place-items-center bg-warm"><Shape sub={p.garment.subcategoryId!} color={p.garment.primaryColor} className="w-3/5" /></div>
  const g = asGarment(p.garment), L = autoLayout(p.example.map((i) => w.slot(w.garment.get(i) ?? g))); return <FlatLay items={layItems(w, p.example).map((x, i) => ({ ...x, canvas: L[i], ...(w.garment.has(x.id) ? {} : { name: t(p.name), color: g.primaryColor, shape: g.subcategoryId }) }))} />
}
const WHY: Record<Match['same'], string> = { kind: 'Like {x}, which you liked, in another color.', twin: 'Very similar to {x}, which you liked.', color: 'It shares the color of {x}, which you liked.', mood: 'It has the same feel as {x}, which you liked.', general: 'A versatile piece that is easy to combine.' }
const shoes = (x: string) => /\b(zapatos?|calzado|shoes?)\b/i.test(x)
/** Always shows things to look for in shops. The search on top narrows it to something specific. */
export function ForYou() {
  const w = useW(), { days } = useWeather(), [sp] = useSearchParams(), [text, setText] = useState(sp.get('q') ?? ''), [kind, setKind] = useState('All'), [n, setN] = useState(9)
  const l = useMemo(() => { const q: Want & { subs: string[]; colors: string[] } = { n, slots: shoes(text) && !subsIn(text).length ? ['shoes'] : KINDS.find((k) => k[0] === kind)![1], subs: subsIn(text), colors: colorsIn(text), temps: days.length > 2 ? { min: Math.min(...days.map((d) => d.tMin)), max: Math.max(...days.map((d) => d.tMax)) } : undefined }, a = forYou(w, q); if (!q.colors.length || !q.subs.length || a.length > 5) return a; const has = new Set(a.map((p) => p.key)); return [...a, ...forYou(w, { ...q, colors: [] }).filter((p) => !has.has(p.key))].slice(0, n) }, [w, days, text, kind, n]), known = !text.trim() || shoes(text) || subsIn(text).length > 0 || colorsIn(text).length > 0
  const title = (p: Match) => t('{item} in {color}', { item: t(p.name), color: `~${p.color}` })
  return <Page title={t('Shopping')} intro={t('Ideas of what to buy that go with your clothes. The more outfits you like, the closer they get to your style.')}>
    <Input type="search" aria-label={t('Looking for something specific?')} placeholder={t('Looking for something specific? Brown boots, white shirt…')} value={text} onChange={(e) => { setText(e.target.value); setN(9) }} />
    <div className="scroll-x -mx-5 mt-3 gap-2 px-5 md:mx-0 md:px-0">{KINDS.map(([k]) => <Chip key={k} on={kind === k} onClick={() => { setKind(k); setN(9) }}>{t(k)}</Chip>)}</div>
    {text.trim().length > 2 && <p className="mt-5 flex flex-wrap items-center gap-x-4 border-y border-line py-2 text-[14px]"><span>{t('Search “{x}” in', { x: text.trim() })}</span><Stores words={text.trim()} /></p>}
    <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-9 md:gap-x-8 lg:grid-cols-3" aria-live="polite">{(known && l.length ? l : forYou(w, { n: 9 })).map((p) => <li key={p.key} className="min-w-0"><Picture p={p} /><h3 className="mt-3">{title(p)}</h3><p className="mt-1 text-[14px]">{t(WHY[p.same], { x: p.because?.name ?? '' })}</p>{p.combos > 0 && <p className="mt-1 text-[14px] text-muted">{t(p.core ? 'It completes {n} outfits with clothes you own.' : 'It goes over {n} outfits you can already make.', { n: p.combos })}</p>}<p className="mt-1.5 flex flex-wrap items-center gap-x-4 text-[14px]"><Stores words={title(p)} /></p></li>)}</ul>
    {known && l.length >= n && n < 36 && <Button className="mt-10" onClick={() => setN(n + 9)}>{t('See more ideas')}</Button>}</Page>
}
