export type ID = string
export type Slot = 'top' | 'midlayer' | 'bottom' | 'fullbody' | 'outer' | 'shoes' | 'bag' | 'belt' | 'jewelry' | 'headwear' | 'scarf' | 'eyewear' | 'other'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type Status = 'available' | 'laundry' | 'dry_cleaner' | 'packed' | 'borrowed' | 'stored' | 'elsewhere' | 'needs_repair' | 'needs_tailoring' | 'does_not_fit' | 'for_sale' | 'to_donate' | 'archived'
export const STATUSES: Status[] = ['available', 'laundry', 'dry_cleaner', 'packed', 'borrowed', 'stored', 'elsewhere', 'needs_repair', 'needs_tailoring', 'does_not_fit', 'for_sale', 'to_donate', 'archived']
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
export const OCCASIONS = ['everyday', 'university', 'office', 'presentation', 'date', 'dinner', 'evening', 'formal', 'travel', 'sport', 'home', 'outdoors'] as const
export type Occasion = (typeof OCCASIONS)[number]

interface Base { id: ID; createdAt: number; updatedAt: number }

/** Attributes shared by owned garments and possible purchases. */
export interface Wearable {
  name: string
  categoryId?: ID; subcategoryId?: ID; roleId?: ID
  brand?: string
  primaryColor?: string; secondaryColors?: string[]
  pattern?: string; material?: string; fit?: string
  aesthetics?: string[]; formality?: number // 1 casual .. 5 formal
  femininity?: number; prominence?: number; comfort?: number // 1..5
  seasons?: Season[]; occasions?: string[]
  tempMin?: number; tempMax?: number
  size?: string; price?: number; currency?: string
}
export interface Garment extends Base, Wearable {
  description?: string; collectionName?: string; reference?: string; url?: string
  // visual
  undertone?: string; saturation?: number; brightness?: number; colorFamily?: string
  print?: string; texture?: string; fabric?: string; transparency?: string; finish?: string; hardware?: string; details?: string
  // fit
  sizeSystem?: string; silhouette?: string; length?: string; neckline?: string; sleeve?: string; waist?: string
  structure?: string; stretch?: string; measurements?: string; currentFit?: string; tailoring?: string
  // style
  styleFamily?: string; casualness?: number; elegance?: number; versatility?: number; weather?: string[]; secondaryRoleIds?: ID[]
  // money
  retailPrice?: number; purchaseDate?: string; purchasePlace?: string; discount?: number; resale?: number
  // usage
  favorite?: boolean; rating?: number; confidence?: number; condition?: string
  locationId?: ID; status: Status; laundry?: string; care?: string; notes?: string
  wearsBeforeWash?: number; lastWashedAt?: number
  /** Wears that happened before the garment was added to the app. */
  priorWears?: number
  preferredImageId?: ID
  /** Waiting for the AI to make a clean new picture of it. */
  /** Example garment, removable with one button. */ sample?: string
  remake?: 'pending' | 'failed'; remakeNote?: string; remakeQuality?: 'best' | 'fast'
  phash?: string
  /** Fields suggested by AI that nobody has confirmed yet. */
  unconfirmed?: string[]
  potentialCombos?: string
}
export type ImageKind = 'original' | 'cutout' | 'enhanced' | 'front' | 'back' | 'detail' | 'additional'
export interface GarmentImage extends Base {
  garmentId: ID; kind: ImageKind; blobId: ID; viewId: ID; thumbId: ID
  width: number; height: number; source: 'camera' | 'local' | 'external'; provider?: string
  sourceImageId?: ID; params?: Record<string, unknown>; review?: string[]; sort: number
}
export interface BlobRow { id: ID; type: string; data: ArrayBuffer; size: number }
export interface Category extends Base { name: string; sort: number; builtin?: boolean }
export interface Subcategory extends Base { categoryId: ID; name: string; slot: Slot; sort: number; formality: number; tempMin: number; tempMax: number; builtin?: boolean; exclude?: boolean }
export interface LabelGroup extends Base { name: string; sort: number }
export interface Label extends Base { name: string; color: string; icon?: string; description?: string; groupId?: ID; sort: number }
export interface LabelLink { id: ID; labelId: ID; target: 'garment' | 'outfit' | 'inspiration' | 'wishlist'; targetId: ID }
export type FieldType = 'text' | 'number' | 'date' | 'boolean' | 'select' | 'multiselect' | 'rating' | 'color'
export interface CustomField extends Base { name: string; type: FieldType; options?: string[]; hidden?: boolean; sort: number }
export interface CustomFieldValue { id: ID; fieldId: ID; garmentId: ID; value: string | number | boolean | string[] }
export interface Collection extends Base { name: string; description?: string; sort: number }
export interface CollectionItem { id: ID; collectionId: ID; garmentId: ID }
export interface CustomCondition { fieldId: ID; op: 'is' | 'contains' | 'gte' | 'lte'; value: string }
export interface Filter {
  q?: string; ids?: ID[]
  labelsAll?: ID[]; labelsAny?: ID[]; labelsNone?: ID[]
  categories?: ID[]; subcategories?: ID[]; colors?: string[]; roles?: ID[]; locations?: ID[]; statuses?: Status[]
  brands?: string[]; sizes?: string[]; seasons?: Season[]; occasions?: string[]; collections?: ID[]
  priceMin?: number; priceMax?: number; currency?: string; tempMin?: number; tempMax?: number
  wearsMin?: number; wearsMax?: number; unwornDays?: number
  favorite?: boolean; unconfirmed?: boolean; noPrice?: boolean
  custom?: CustomCondition[]
  /** 'any' joins the filled groups with OR instead of AND. Exclusions always apply. */
  join?: 'all' | 'any'
}
export interface SmartCollection extends Base { name: string; filter: Filter; sort: number }
export interface Role extends Base { name: string; description: string; sort: number; target?: number; key?: string }
export interface Location extends Base { name: string; sort: number }

export interface CanvasItem { x: number; y: number; w: number; rot: number; z: number }
export interface Outfit extends Base {
  name: string; notes?: string; explanation?: string[]; occasion?: string; favorite?: boolean; /** In line to be worn. */ want?: boolean; rating?: number
  background?: string; texts?: { id: ID; text: string; x: number; y: number; size: number }[]
  source: 'manual' | 'engine' | 'recreated' | 'assistant'; inspirationId?: ID; versionOf?: ID; previewId?: ID
}
export interface OutfitItem { id: ID; outfitId: ID; garmentId: ID; canvas?: CanvasItem; snapshot: { name: string; color?: string; thumbId?: ID; slot?: Slot } }
export interface OutfitCollection extends Base { name: string; outfitIds: ID[] }
export type Verdict = 'love' | 'like' | 'dislike' | 'skip'
export interface OutfitFeedback extends Base { verdict: Verdict; garmentIds: ID[]; reasons: string[]; liked?: string[]; dislikedGarmentId?: ID; occasion?: string; origin: 'swipe' | 'wear' | 'studio'; facts: { colors: string[]; formality: number; aesthetics: string[]; silhouette: string } }
export interface WearEvent extends Base { date: string; garmentIds: ID[]; outfitId?: ID; eventId?: ID; snapshot: string[]; rating?: number; notes?: string }

export interface Board extends Base { name: string; influence: number; excluded?: boolean; pinterestId?: string; sort: number }
export interface InspirationImage extends Base { boardIds: ID[]; blobId: ID; thumbId: ID; width: number; height: number; notes?: string; favorite?: boolean; sourceUrl?: string; externalId?: string; phash?: string }
export interface LookPiece { subcategoryId?: ID; slot: Slot; color?: string; description?: string; confidence?: number }
export interface InspirationAnalysis extends Base { imageId: ID; palette: { hex: string; share: number }[]; pieces: LookPiece[]; aesthetics: string[]; formality?: number; notes?: string; source: 'manual' | 'ai'; provider?: string; silhouettes?: string[]; techniques?: string[]; textures?: string[] }

export interface Wishlist extends Base { name: string; budget?: number; currency?: string }
export interface WishlistItem extends Base, Wearable { wishlistId: ID; url?: string; targetPrice?: number; priority: number; notes?: string; desiredDate?: string; purchaseStatus: 'considering' | 'waiting' | 'purchased' | 'dismissed'; blobId?: ID; thumbId?: ID; viewId?: ID; priceHistory: { date: string; price: number }[]; expectedWearsPerMonth?: number; garmentId?: ID; phash?: string }
export interface ShoppingComparison extends Base { name: string; itemIds: ID[]; notes?: string }
export interface PurchaseRecommendation extends Base { key: string; state: 'dismissed' | 'saved'; budgetMin?: number; budgetMax?: number }
export interface Capsule extends Base { name: string; garmentIds: ID[]; settings: Record<string, unknown>; notes?: string }
export interface CalendarEvent extends Base { date: string; time?: string; title: string; occasion?: string; outfitId?: ID; notes?: string; kind: 'outfit' | 'event'; worn?: boolean; wearEventId?: ID; photoId?: ID; rating?: number; weather?: DayWeather; externalId?: string; avoidRepeats?: boolean }
export interface Trip extends Base { name: string; destination: string; lat?: number; lon?: number; start: string; end: string; activities: string[]; luggage: 'personal' | 'carry_on' | 'checked'; laundry: boolean; walking: 'low' | 'medium' | 'high'; formality: number; weather: DayWeather[]; weatherSource: 'forecast' | 'manual'; days: { date: string; garmentIds: ID[]; alternativeIds: ID[]; kind: 'travel' | 'day' }[]; notes?: string }
export interface PackingItem { id: ID; tripId: ID; garmentId?: ID; name: string; packed: boolean; reason?: string; sort: number }
export interface Maintenance extends Base { garmentId: ID; kind: 'wash' | 'dry_clean' | 'repair' | 'tailoring' | 'condition' | 'other'; date: string; notes?: string; cost?: number; currency?: string; due?: string; done: boolean }
export interface AIJob extends Base { kind: string; targetId?: ID; state: 'queued' | 'running' | 'done' | 'failed'; mode?: string; error?: string; cacheKey?: string; result?: unknown }
export interface AIUsage { id: ID; createdAt: number; operation: string; provider: string; cost?: number; currency?: string; images: number; cached: boolean }
export interface Correction extends Base { field: string; suggested: string; corrected: string; context?: string }
export interface Formula extends Base { name: string; subcategoryIds: ID[]; weekday?: number }
export interface Challenge extends Base { kind: string; startedAt: number; finishedAt?: number; garmentIds?: ID[] }
export interface ChatMessage { id: ID; createdAt: number; role: 'user' | 'assistant'; text: string; outfits?: ID[][]; garmentIds?: ID[]; link?: { label: string; to: string }; source?: 'local' | 'ai'; pending?: PendingAction; chips?: string[] }
export interface PendingAction { kind: string; label: string; payload: any; state?: 'done' | 'cancelled' }
export interface TrashRow { id: ID; createdAt: number; label: string; rows: Record<string, any[]> }
export interface KV { key: string; value: any }

export interface DayWeather { date: string; tMax: number; tMin: number; feelsMax?: number; feelsMin?: number; rain: number; wind: number; humidity?: number; code?: number; source: 'forecast' | 'manual' }

export const SLIDERS = [
  ['classicTrendy', 'Classic', 'Trendy'], ['minimalMaximal', 'Minimalist', 'Maximalist'], ['casualFormal', 'Casual', 'Formal'],
  ['masculineFeminine', 'Masculine', 'Feminine'], ['neutralColorful', 'Neutral', 'Colorful'], ['relaxedStructured', 'Relaxed', 'Structured'],
  ['traditionalExperimental', 'Traditional', 'Experimental'], ['understatedBold', 'Understated', 'Bold'], ['practicalFashion', 'Practical', 'Fashion-focused'],
] as const
export type SliderKey = (typeof SLIDERS)[number][0]
export interface StyleProfile {
  name?: string; description?: string; aesthetics: string[]; dislikedAesthetics: string[]; currentStyle?: string; aspirationalStyle?: string
  lifestyle?: string; profession?: string; activities: string[]; dressCodes?: string; silhouettes?: string; cuts?: string; materials?: string; patterns?: string
  colors: string[]; avoidedColors: string[]; comfort?: string; climate?: string; activity?: string; walking?: string
  budgetMonthly?: number; budgetCurrency?: string; shopping?: string; brands?: string; references?: string; goals?: string
  height?: string; measurements?: string; sizes?: string; shoeSize?: string; fitPrefs?: string; photoIds?: ID[]
  sliders: Partial<Record<SliderKey, number>> // -2 .. 2
  garmentOverrides?: Record<ID, number>
  coldTolerance: number // -2 feels cold easily .. 2 feels warm easily
  done?: boolean
}
export interface ColorProfile { season?: string; undertone?: string; contrast?: string; chroma?: string; value?: string; best: string[]; acceptable: string[]; less: string[]; neutrals: string[]; metals?: string; analysisBlobId?: ID; weight: number }
export interface Settings {
  language: 'en' | 'es'; currency: string; units: 'c' | 'f'; backendUrl: string; localOnly: boolean; personalPhotoConsent: boolean; preferLocal: boolean
  monthlyLimit?: number; keepFullOriginals: boolean; exploration: number; chatHistory: boolean; googleClientId: string
  supabaseUrl: string; supabaseKey: string
  place?: { name: string; lat: number; lon: number }; manualWeather?: DayWeather
  homeSections: { id: string; hidden?: boolean }[]; lastBackupAt?: number; sidebarCollapsed?: boolean; closetColumns?: number; rates: Record<string, number>
  /** Off by default: the app shows the everyday tools only. */
  advanced?: boolean
  indoor?: 'heated' | 'cooled' | 'neutral'
}
