import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { BarChart3, CalendarDays, Home, Images, Menu, MessageCircle, PanelLeft, Plus, Scissors, Search, Settings, Shirt, ShoppingBag, User, X } from 'lucide-react'
import { APP_NAME } from '@/config/app'
import { patchSettings } from '@/db/repo'
import { useApp } from '@/state/app'
import { useW } from '@/state/data'
import { useHealth } from '@/state/actions'
import { t } from '@/i18n'
import { matches } from '@/lib/filters'
import { Button, cx, IconButton, LinkButton, Sheet } from '@/ui/kit'
import { GarmentImg, Img, OutfitLay } from '@/ui/media'
const Assistant = lazy(() => import('./assistant').then((m) => ({ default: m.Assistant })))

const NAV = [['/', 'Today', Home], ['/closet', 'My closet', Shirt], ['/studio', 'Outfits', Scissors]] as const
const REST = [['/inspiration', 'Inspiration', Images], ['/planner', 'Planner', CalendarDays], ['/shopping', 'Shopping', ShoppingBag], ['/insights', 'Insights', BarChart3], ['/profile', 'My style', User], ['/settings', 'Settings', Settings]] as const

export function Shell({ children }: { children: ReactNode }) {
  const w = useW(), s = useApp(), slim = !!w.t.settings.sidebarCollapsed, loc = useLocation(); useHealth()
  useEffect(() => { window.scrollTo(0, 0); s.set({ more: false, search: false, assistant: false }) }, [loc.pathname]) // eslint-disable-line
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); useApp.setState({ search: true }) } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const item = ([to, l, I]: (typeof NAV)[number] | (typeof REST)[number]) => <NavLink key={to} to={to} end={to === '/'} title={slim ? t(l) : undefined} aria-label={slim ? t(l) : undefined} className={({ isActive }) => cx('flex min-h-11 items-center gap-3.5 rounded-sm px-3 text-[15px] transition-colors', isActive ? 'bg-sand/80 text-ink' : 'text-muted hover:text-ink', slim && 'justify-center')}><I size={19} strokeWidth={1.45} />{!slim && t(l)}</NavLink>
  return <div className="flex min-h-dvh">
    <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }} className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-ink focus:px-4 focus:py-2 focus:text-warm">{t('Skip to content')}</a>
    <aside className={cx('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line px-3 py-5 transition-[width] duration-300 md:flex', slim ? 'w-[70px]' : 'w-[228px]')}>
      <div className={cx('mb-7 flex items-center', slim ? 'justify-center' : 'justify-between pl-3')}>{!slim && <Link to="/" className="font-serif text-[1.6rem] leading-none">{APP_NAME}</Link>}<IconButton label={t(slim ? 'Expand menu' : 'Collapse menu')} onClick={() => void patchSettings({ sidebarCollapsed: !slim })}><PanelLeft size={18} strokeWidth={1.4} /></IconButton></div>
      <nav aria-label={t('Main')} className="flex flex-1 flex-col gap-0.5">{NAV.map(item)}<div className="mt-5 flex flex-col gap-0.5 border-t border-line pt-5">{REST.map(item)}</div></nav>
    </aside>
    <div className="min-w-0 flex-1">
      <div className="sticky top-0 z-30 flex h-14 items-center gap-1 bg-ivory px-3 md:h-16 md:px-7">
        <Link to="/" className="px-2 font-serif text-[1.55rem] leading-none md:hidden">{APP_NAME}</Link>
        <button type="button" onClick={() => s.set({ search: true })} className="ml-2 hidden min-h-11 max-w-md flex-1 items-center gap-3 border-b border-line px-1 text-left text-[14px] text-muted hover:border-taupe md:flex"><Search size={17} strokeWidth={1.5} />{t('Search pieces, outfits and inspiration')}</button>
        <div className="ml-auto flex items-center"><IconButton label={t('Search')} className="md:!hidden" onClick={() => s.set({ search: true })}><Search size={20} strokeWidth={1.5} /></IconButton><IconButton label={t('Ask your stylist')} onClick={() => s.set({ assistant: true })}><MessageCircle size={20} strokeWidth={1.5} /></IconButton><LinkButton to="/add" v="solid" s="sm" className="ml-1 max-md:!hidden"><Plus size={16} />{t('Add item')}</LinkButton></div>
      </div>
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
    </div>
    <nav aria-label={t('Main')} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-ivory pb-[env(safe-area-inset-bottom)] md:hidden">
      <NavLink to="/" end className={({ isActive }) => cx('flex min-h-[62px] flex-col items-center justify-center gap-1 text-[12px]', isActive ? 'text-ink' : 'text-muted')}>{({ isActive }) => <><Home size={22} strokeWidth={isActive ? 1.9 : 1.4} />{t('Today')}</>}</NavLink>
      <NavLink to="/closet" className={({ isActive }) => cx('flex min-h-[62px] flex-col items-center justify-center gap-1 text-[12px]', isActive ? 'text-ink' : 'text-muted')}>{({ isActive }) => <><Shirt size={22} strokeWidth={isActive ? 1.9 : 1.4} />{t('Closet')}</>}</NavLink>
      <Link to="/add" aria-label={t('Add garments')} className="flex min-h-[62px] items-center justify-center"><span className="grid size-12 place-items-center rounded-full bg-ink text-warm"><Plus size={24} strokeWidth={1.6} /></span></Link>
      <NavLink to="/studio" className={({ isActive }) => cx('flex min-h-[62px] flex-col items-center justify-center gap-1 text-[12px]', isActive ? 'text-ink' : 'text-muted')}>{({ isActive }) => <><Scissors size={22} strokeWidth={isActive ? 1.9 : 1.4} />{t('Outfits')}</>}</NavLink>
      <button type="button" onClick={() => s.set({ more: true })} className="flex min-h-[62px] flex-col items-center justify-center gap-1 text-[12px] text-muted"><Menu size={21} strokeWidth={1.4} />{t('More')}</button>
    </nav>
    <Sheet open={s.more} onClose={() => s.set({ more: false })} title={t('More')}><nav className="flex flex-col">{REST.map(([to, l, I]) => <Link key={to} to={to} className="flex min-h-14 items-center gap-4 border-b border-line text-[16px]"><I size={20} strokeWidth={1.4} />{t(l)}</Link>)}</nav></Sheet>
    <SearchSheet /><Sheet open={s.assistant} onClose={() => s.set({ assistant: false })} title={t('Your stylist')} side><Suspense fallback={<div className="skeleton h-40" />}><Assistant /></Suspense></Sheet>
    <Toasts /><ConfirmSheet /><Updater />
  </div>
}
function SearchSheet() {
  const w = useW(), open = useApp((s) => s.search), set = useApp((s) => s.set), nav = useNavigate(), [q, setQ] = useState(''); useEffect(() => { if (open) setQ('') }, [open])
  const r = useMemo(() => { const k = q.trim().toLowerCase(); if (k.length < 2) return null; return { g: w.t.garments.filter((g) => matches(g, { q: k }, w)).slice(0, 8), o: w.t.outfits.filter((o) => `${o.name} ${o.notes ?? ''} ${t(o.occasion ?? '')}`.toLowerCase().includes(k)).slice(0, 4), i: w.t.inspiration.filter((i) => `${i.notes ?? ''} ${i.boardIds.map((b) => w.board.get(b)?.name).join(' ')} ${w.analysisOf(i.id)?.aesthetics.join(' ') ?? ''}`.toLowerCase().includes(k)).slice(0, 4), l: w.t.labels.filter((l) => l.name.toLowerCase().includes(k)).slice(0, 5), w: w.t.wishlistItems.filter((i) => `${i.name} ${i.brand ?? ''}`.toLowerCase().includes(k)).slice(0, 4) } }, [q, w])
  const go = (to: string) => { set({ search: false }); nav(to) }; const none = r && !r.g.length && !r.o.length && !r.i.length && !r.l.length && !r.w.length
  return <Sheet open={open} onClose={() => set({ search: false })} title={t('Search')}><input autoFocus aria-label={t('Search')} className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Name, colour, brand, label…')} onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) go(`/closet?q=${encodeURIComponent(q.trim())}`) }} />
    <div className="mt-4 min-h-40" aria-live="polite">{!r && <p className="text-muted">{t('Type at least two letters.')}</p>}{none && <p>{t('Nothing matches “{q}”.', { q })}</p>}
      {r?.l.map((l) => <button key={l.id} type="button" onClick={() => go(`/closet?f=${encodeURIComponent(JSON.stringify({ labelsAny: [l.id] }))}`)} className="flex min-h-11 w-full items-center gap-3 text-left"><i className="size-3 rounded-full" style={{ background: l.color }} />{l.name}<span className="ml-auto text-[13px] text-muted">{t('Label')}</span></button>)}
      {r?.g.map((g) => <button key={g.id} type="button" onClick={() => go(`/closet/${g.id}`)} className="flex w-full items-center gap-4 border-b border-line py-2 text-left"><GarmentImg g={g} className="h-14 w-11 shrink-0" /><span className="min-w-0 flex-1 truncate">{g.name}</span><span className="text-[13px] text-muted">{t(w.sub(g)?.name ?? '')}</span></button>)}
      {r?.o.map((o) => <button key={o.id} type="button" onClick={() => go(`/studio/outfits/${o.id}`)} className="flex w-full items-center gap-4 border-b border-line py-2 text-left"><OutfitLay id={o.id} className="w-11 shrink-0" /><span className="min-w-0 flex-1 truncate">{o.name}</span><span className="text-[13px] text-muted">{t('Outfit')}</span></button>)}
      {r?.w.map((i) => <button key={i.id} type="button" onClick={() => go(`/shopping/${i.id}`)} className="flex min-h-12 w-full items-center gap-4 border-b border-line py-2 text-left"><span className="min-w-0 flex-1 truncate">{i.name}</span><span className="text-[13px] text-muted">{t('Wishlist')}</span></button>)}
      {!!r?.i.length && <div className="mt-4 grid grid-cols-4 gap-2">{r.i.map((i) => <button key={i.id} type="button" aria-label={i.notes || t('Inspiration')} onClick={() => go(`/inspiration/${i.id}`)}><Img id={i.thumbId} alt="" fit="cover" className="aspect-[3/4]" /></button>)}</div>}
    </div></Sheet>
}
function Toasts() { const { toasts, dismiss } = useApp(); return <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(70px+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 md:bottom-6"><AnimatePresence>{toasts.map((x) => <motion.div key={x.id} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} role={x.tone ? 'alert' : undefined} className={cx('pointer-events-auto flex min-h-12 max-w-md items-center gap-3 rounded-sm pl-4 pr-1 text-[14px] text-warm', x.tone ? 'bg-wine' : 'bg-ink')}><span className="py-2.5">{x.text}</span>{x.action && <button type="button" className="min-h-11 px-2 font-medium underline underline-offset-4" onClick={() => { x.action!.run(); dismiss(x.id) }}>{x.action.label}</button>}<button type="button" aria-label={t('Dismiss')} className="grid size-10 place-items-center" onClick={() => dismiss(x.id)}><X size={16} /></button></motion.div>)}</AnimatePresence></div> }
function ConfirmSheet() { const c = useApp((s) => s.confirm); return <Sheet open={!!c} onClose={() => c?.done(false)} title={c?.title ?? ''} footer={<><Button onClick={() => c?.done(false)}>{t('Cancel')}</Button><Button v={c?.danger ? 'wine' : 'solid'} onClick={() => c?.done(true)}>{c?.action}</Button></>}><p className="max-w-[54ch]">{c?.body}</p></Sheet> }
function Updater() { const { needRefresh: [need], updateServiceWorker } = useRegisterSW(); return need ? <div className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-4 bg-ink p-2 text-[14px] text-warm"><span>{t('A new version is ready.')}</span><button type="button" className="min-h-10 px-2 underline underline-offset-4" onClick={() => void updateServiceWorker(true)}>{t('Update now')}</button></div> : null }
