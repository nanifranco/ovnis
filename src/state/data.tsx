import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { DEFAULT_COLOR, DEFAULT_SETTINGS, DEFAULT_STYLE } from '@/db/repo'
import type { Settings } from '@/db/types'
import { Wardrobe, type Tables } from '@/lib/wardrobe'

const bySort = <T extends { sort: number }>(a: T[]) => a.sort((x, y) => x.sort - y.sort)
export async function loadTables(): Promise<Tables> {
  const [garments, images, categories, subcategories, labels, labelGroups, labelLinks, customFields, customValues, collections, collectionItems, smartCollections, roles, locations, outfits, outfitItems, feedback, wearEvents, boards, inspiration, analyses, wishlists, wishlistItems, capsules, events, trips, packing, formulas, challenges, maintenance, kv] = await Promise.all([
    db.garments.toArray(), db.garmentImages.toArray(), db.categories.toArray(), db.subcategories.toArray(), db.labels.toArray(), db.labelGroups.toArray(), db.labelLinks.toArray(), db.customFields.toArray(), db.customFieldValues.toArray(), db.collections.toArray(), db.collectionItems.toArray(), db.smartCollections.toArray(), db.roles.toArray(), db.locations.toArray(),
    db.outfits.toArray(), db.outfitItems.toArray(), db.feedback.toArray(), db.wearEvents.toArray(), db.boards.toArray(), db.inspiration.toArray(), db.analyses.toArray(), db.wishlists.toArray(), db.wishlistItems.toArray(), db.capsules.toArray(), db.events.toArray(), db.trips.toArray(), db.packing.toArray(), db.formulas.toArray(), db.challenges.toArray(), db.maintenance.toArray(), db.kv.bulkGet(['settings', 'style', 'color']),
  ])
  return { garments: garments.sort((a, b) => b.createdAt - a.createdAt), images, categories: bySort(categories), subcategories: bySort(subcategories), labels: bySort(labels), labelGroups: bySort(labelGroups), labelLinks, customFields: bySort(customFields), customValues, collections: bySort(collections), collectionItems, smartCollections: bySort(smartCollections), roles: bySort(roles), locations: bySort(locations), outfits: outfits.sort((a, b) => b.updatedAt - a.updatedAt), outfitItems, feedback: feedback.sort((a, b) => b.createdAt - a.createdAt), wearEvents: wearEvents.sort((a, b) => b.date.localeCompare(a.date)), boards: bySort(boards), inspiration: inspiration.sort((a, b) => b.createdAt - a.createdAt), analyses, wishlists, wishlistItems, capsules, events: events.sort((a, b) => a.date.localeCompare(b.date)), trips: trips.sort((a, b) => b.start.localeCompare(a.start)), packing: bySort(packing), formulas, challenges, maintenance,
    settings: simpler({ ...DEFAULT_SETTINGS, ...kv[0]?.value }), /* There is no screen to edit them any more, so old answers stay saved but no longer steer anything. */ style: DEFAULT_STYLE, color: DEFAULT_COLOR }
}
/** Home as first published showed nine sections. If nobody touched it, use the short version. */
const FIRST_HOME = 'today,alternatives,planned,recent,inspiration,forgotten,ideas,composition,shopping'
const simpler = (s: Settings): Settings => (s.homeSections.every((x) => x.hidden === undefined) && s.homeSections.map((x) => x.id).join() === FIRST_HOME ? { ...s, homeSections: DEFAULT_SETTINGS.homeSections } : s)
const Ctx = createContext<Wardrobe | null>(null)
export const useW = () => useContext(Ctx)!
export const useAdvanced = () => !!useContext(Ctx)?.t.settings.advanced
/** True once a personal backend is set up; until then its features stay out of sight. */
export const useBackend = () => !!useContext(Ctx)?.t.settings.backendUrl
export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const t = useLiveQuery(loadTables, []); const w = useMemo(() => (t ? new Wardrobe(t) : null), [t])
  return w ? <Ctx.Provider value={w}>{children}</Ctx.Provider> : <>{fallback}</>
}
