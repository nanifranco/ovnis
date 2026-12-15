import type * as T from '@/db/types'
import { es } from '@/i18n/es'
import { familyOf } from './color'

export interface Tables {
  garments: T.Garment[]; images: T.GarmentImage[]; categories: T.Category[]; subcategories: T.Subcategory[]; labels: T.Label[]; labelGroups: T.LabelGroup[]; labelLinks: T.LabelLink[]
  customFields: T.CustomField[]; customValues: T.CustomFieldValue[]; collections: T.Collection[]; collectionItems: T.CollectionItem[]; smartCollections: T.SmartCollection[]; roles: T.Role[]; locations: T.Location[]
  outfits: T.Outfit[]; outfitItems: T.OutfitItem[]; feedback: T.OutfitFeedback[]; wearEvents: T.WearEvent[]; boards: T.Board[]; inspiration: T.InspirationImage[]; analyses: T.InspirationAnalysis[]
  wishlists: T.Wishlist[]; wishlistItems: T.WishlistItem[]; capsules: T.Capsule[]; events: T.CalendarEvent[]; trips: T.Trip[]; packing: T.PackingItem[]; formulas: T.Formula[]; challenges: T.Challenge[]; maintenance: T.Maintenance[]
  settings: T.Settings; style: T.StyleProfile; color: T.ColorProfile
}
const by = <X extends { id: string }>(a: X[]) => new Map(a.map((x) => [x.id, x]))
const group = <X,>(a: X[], k: (x: X) => string) => { const m = new Map<string, X[]>(); for (const x of a) { const i = k(x); const l = m.get(i); l ? l.push(x) : m.set(i, [x]) } return m }

/** Read-only, indexed view of the database. Everything that reasons about clothes takes one of these. */
export class Wardrobe {
  garment; category; subcategory; role; label; location; board
  private links; private wearBy = new Map<string, T.WearEvent[]>(); private imgs; private vals; private cols; private items; private anal
  constructor(public t: Tables) {
    this.garment = by(t.garments); this.category = by(t.categories); this.subcategory = by(t.subcategories); this.role = by(t.roles); this.label = by(t.labels); this.location = by(t.locations); this.board = by(t.boards)
    this.links = new Map([...group(t.labelLinks, (l) => l.targetId)].map(([k, v]) => [k, new Set(v.map((x) => x.labelId))])); this.imgs = group(t.images, (i) => i.garmentId)
    this.vals = new Map(t.customValues.map((v) => [v.fieldId + v.garmentId, v.value])); this.cols = new Map([...group(t.collectionItems, (c) => c.collectionId)].map(([k, v]) => [k, new Set(v.map((x) => x.garmentId))]))
    this.items = group(t.outfitItems, (i) => i.outfitId); this.anal = new Map(t.analyses.map((a) => [a.imageId, a]))
    for (const e of t.wearEvents) for (const g of new Set(e.garmentIds)) { const l = this.wearBy.get(g); l ? l.push(e) : this.wearBy.set(g, [e]) }
  }
  static empty = new Set<string>()
  labelsOf = (id: string): Set<string> => this.links.get(id) ?? Wardrobe.empty
  imagesOf = (id: string) => (this.imgs.get(id) ?? []).sort((a, b) => a.sort - b.sort)
  display(g: T.Garment): T.GarmentImage | undefined { const l = this.imagesOf(g.id); return l.find((i) => i.id === g.preferredImageId) ?? l[0] }
  cutout(g: T.Garment): T.GarmentImage | undefined { const l = this.imagesOf(g.id); const p = l.find((i) => i.id === g.preferredImageId); return p && (p.kind === 'cutout' || p.kind === 'enhanced') ? p : l.filter((i) => i.kind === 'cutout').at(-1) ?? p ?? l[0] }
  customValue = (f: string, g: string) => this.vals.get(f + g)
  collectionGarments = (c: string): Set<string> => this.cols.get(c) ?? Wardrobe.empty
  itemsOf = (o: string) => this.items.get(o) ?? []
  analysisOf = (i: string) => this.anal.get(i)
  wearsOf = (id: string) => this.wearBy.get(id) ?? []
  wears = (id: string) => this.wearsOf(id).length + (this.garment.get(id)?.priorWears ?? 0)
  lastWorn = (id: string): string | undefined => this.wearsOf(id).reduce<string | undefined>((m, e) => (!m || e.date > m ? e.date : m), undefined)
  costPerWear(g: T.Garment): number | null | undefined { if (g.price == null) return undefined; const n = this.wears(g.id); return n ? g.price / n : null }
  sub = (g: T.Wearable) => (g.subcategoryId ? this.subcategory.get(g.subcategoryId) : undefined)
  slot(g: T.Wearable): T.Slot { const s = this.sub(g)?.slot; if (s) return s; const c = g.categoryId; return c === 'cat-tops' ? 'top' : c === 'cat-bottoms' ? 'bottom' : c === 'cat-fullbody' ? 'fullbody' : c === 'cat-outerwear' ? 'outer' : c === 'cat-shoes' ? 'shoes' : 'other' }
  formality = (g: T.Wearable) => g.formality ?? this.sub(g)?.formality ?? 2.5
  tempRange = (g: T.Wearable): [number, number] => { const s = this.sub(g); return [g.tempMin ?? s?.tempMin ?? -20, g.tempMax ?? s?.tempMax ?? 45] }
  roleKey = (g: T.Wearable) => (g.roleId ? this.role.get(g.roleId)?.key ?? g.roleId : 'unclassified')
  active = () => this.t.garments.filter((g) => g.status !== 'archived')
  /** Garments the engine may use: available, and of a kind that belongs in an outfit. */
  usable = (includeUnavailable = false) => this.t.garments.filter((g) => (includeUnavailable ? g.status !== 'archived' : g.status === 'available') && !this.sub(g)?.exclude && g.categoryId)
  wearsSinceWash(g: T.Garment) { return this.wearsOf(g.id).filter((e) => !g.lastWashedAt || e.createdAt > g.lastWashedAt).length }
  haystack(g: T.Garment): string { const bi = (s?: string) => (s ? `${s} ${es[s] ?? ''}` : ''); return [g.name, g.brand, g.description, g.notes, g.material, g.fabric, g.pattern, g.collectionName, g.reference, bi(familyOf(g.primaryColor)), bi(this.category.get(g.categoryId ?? '')?.name), bi(this.sub(g)?.name), bi(this.role.get(g.roleId ?? '')?.name), g.locationId && this.location.get(g.locationId)?.name, ...(g.aesthetics ?? []), ...(g.occasions ?? []).map(bi), ...[...this.labelsOf(g.id)].map((l) => this.label.get(l)?.name)].filter(Boolean).join(' ').toLowerCase() }
}
