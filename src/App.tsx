import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { HashRouter, Route, Routes, Navigate } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { APP_NAME } from './config/app'
import { db } from './db/db'
import { seed } from './db/seed'
import { emptyTrash } from './db/repo'
import { DataProvider, useW } from './state/data'
import { setLang, t } from './i18n'
import { Shell } from './features/shell'
import { Button, LinkButton, Page } from './ui/kit'
import { Home } from './features/home'
import { Closet } from './features/closet'
const L = <K extends string>(f: () => Promise<Record<K, React.ComponentType<any>>>, k: K) => lazy(() => f().then((m) => ({ default: m[k] })))
const g = () => import('./features/garment'), o = () => import('./features/organize'), s = () => import('./features/studio'), i = () => import('./features/inspiration'), p = () => import('./features/planner'), sh = () => import('./features/shopping'), x = () => import('./features/plans')
const Garment = L(g, 'GarmentPage'), Editor = L(g, 'GarmentEditor'), Add = L(() => import('./features/add'), 'Add'), Lab = L(() => import('./features/imagelab'), 'ImageLab')
const Collections = L(o, 'Collections'), Labels = L(o, 'Labels'), Review = L(o, 'Review'), Care = L(o, 'Care')
const Studio = L(s, 'Studio'), Outfit = L(s, 'OutfitPage'), Swipe = L(() => import('./features/swipe'), 'Swipe'), Builder = L(() => import('./features/builder'), 'Builder')
const Formulas = L(x, 'Formulas'), Capsules = L(x, 'Capsules'), Challenges = L(x, 'Challenges')
const Boards = L(i, 'Boards'), Look = L(i, 'Look'), InspProfile = L(i, 'InspirationProfile')
const Planner = L(p, 'Planner'), Trips = L(() => import('./features/trips'), 'Trips'), TripPage = L(() => import('./features/trips'), 'TripPage')
const ForYou = L(sh, 'ForYou'), Wish = L(sh, 'WishlistPage'), WishItem = L(sh, 'WishItemPage'), Gaps = L(sh, 'Gaps'), Compare = L(sh, 'Compare')
const Insights = L(() => import('./features/insights'), 'Insights'), Settings = L(() => import('./features/settings'), 'SettingsPage')

const Splash = () => <div className="grid min-h-dvh place-items-center" role="status" aria-label={APP_NAME}><span className="font-serif text-4xl">{APP_NAME}</span></div>
export class Boundary extends Component<{ children: ReactNode }, { e?: Error }> {
  state: { e?: Error } = {}; static getDerivedStateFromError(e: Error) { return { e } }
  render() { return this.state.e ? <Page title={t('This screen could not open')} intro={t('Your wardrobe is safe on this device. Reload to try again; if it keeps happening, export a backup from Settings.')}><p className="mb-6 text-[13px] text-muted">{this.state.e.message}</p><Button v="solid" onClick={() => location.reload()}>{t('Reload')}</Button></Page> : this.props.children }
}
const Missing = () => <Page title={t('That page does not exist')}><LinkButton to="/" v="solid">{t('Go home')}</LinkButton></Page>
function Localized() {
  const w = useW(); setLang(w.t.settings.language)
  return <Shell key={w.t.settings.language}><Boundary><Suspense fallback={<div className="p-9"><div className="skeleton h-12 w-64" /><div className="skeleton mt-8 h-80" /></div>}><Routes>
    <Route index element={<Home />} /><Route path="closet" element={<Closet />} /><Route path="closet/collections" element={<Collections />} /><Route path="closet/labels" element={<Labels />} /><Route path="closet/review" element={<Review />} /><Route path="closet/care" element={<Care />} />
    <Route path="closet/:id" element={<Garment />} /><Route path="closet/:id/edit" element={<Editor />} /><Route path="closet/:id/photo/:imageId" element={<Lab />} /><Route path="add" element={<Add />} />
    <Route path="studio" element={<Studio />} /><Route path="studio/discover" element={<Swipe />} /><Route path="studio/canvas" element={<Builder />} /><Route path="studio/canvas/:id" element={<Builder />} /><Route path="studio/outfits" element={<Navigate to="/planner" replace />} /><Route path="studio/outfits/:id" element={<Outfit />} /><Route path="studio/formulas" element={<Formulas />} /><Route path="studio/capsules" element={<Capsules />} /><Route path="studio/challenges" element={<Challenges />} />
    <Route path="inspiration" element={<Boards />} /><Route path="inspiration/profile" element={<InspProfile />} /><Route path="inspiration/:id" element={<Look />} />
    <Route path="planner" element={<Planner />} /><Route path="planner/trips" element={<Trips />} /><Route path="planner/trips/:id" element={<TripPage />} />
    <Route path="shopping" element={<ForYou />} /><Route path="shopping/list" element={<Wish />} /><Route path="shopping/gaps" element={<Gaps />} /><Route path="shopping/compare" element={<Compare />} /><Route path="shopping/:id" element={<WishItem />} />
    <Route path="insights" element={<Insights />} /><Route path="profile" element={<Navigate to="/" replace />} /><Route path="settings" element={<Settings />} /><Route path="*" element={<Missing />} />
  </Routes></Suspense></Boundary></Shell>
}
export function App() {
  const [st, set] = useState<'wait' | 'ok' | string>('wait')
  useEffect(() => { db.open().then(() => seed(db)).then(() => { set('ok'); void navigator.storage?.persist?.().catch(() => false); void emptyTrash(30 * 864e5) }).catch((e) => set(String(e?.message ?? e))) }, [])
  if (st === 'wait') return <Splash />
  if (st !== 'ok') return <Page title="The wardrobe could not be opened" intro="This browser is blocking local storage. Private windows often do. Open the app in a normal window."><p className="text-[13px] text-muted">{st}</p></Page>
  return <MotionConfig reducedMotion="user"><HashRouter><DataProvider fallback={<Splash />}><Localized /></DataProvider></HashRouter></MotionConfig>
}
