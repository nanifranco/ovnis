import Dexie, { type Table } from 'dexie'
import type * as T from './types'

export class WardrobeDB extends Dexie {
  garments!: Table<T.Garment, string>; garmentImages!: Table<T.GarmentImage, string>; blobs!: Table<T.BlobRow, string>
  categories!: Table<T.Category, string>; subcategories!: Table<T.Subcategory, string>
  labels!: Table<T.Label, string>; labelGroups!: Table<T.LabelGroup, string>; labelLinks!: Table<T.LabelLink, string>
  customFields!: Table<T.CustomField, string>; customFieldValues!: Table<T.CustomFieldValue, string>
  collections!: Table<T.Collection, string>; collectionItems!: Table<T.CollectionItem, string>; smartCollections!: Table<T.SmartCollection, string>
  roles!: Table<T.Role, string>; locations!: Table<T.Location, string>
  outfits!: Table<T.Outfit, string>; outfitItems!: Table<T.OutfitItem, string>; outfitCollections!: Table<T.OutfitCollection, string>
  feedback!: Table<T.OutfitFeedback, string>; wearEvents!: Table<T.WearEvent, string>
  boards!: Table<T.Board, string>; inspiration!: Table<T.InspirationImage, string>; analyses!: Table<T.InspirationAnalysis, string>
  wishlists!: Table<T.Wishlist, string>; wishlistItems!: Table<T.WishlistItem, string>; comparisons!: Table<T.ShoppingComparison, string>; recommendations!: Table<T.PurchaseRecommendation, string>
  capsules!: Table<T.Capsule, string>; events!: Table<T.CalendarEvent, string>; trips!: Table<T.Trip, string>; packing!: Table<T.PackingItem, string>
  maintenance!: Table<T.Maintenance, string>; aiJobs!: Table<T.AIJob, string>; aiUsage!: Table<T.AIUsage, string>; corrections!: Table<T.Correction, string>
  formulas!: Table<T.Formula, string>; challenges!: Table<T.Challenge, string>; chat!: Table<T.ChatMessage, string>; trash!: Table<T.TrashRow, string>
  kv!: Table<T.KV, string>

  // The internal name stays as it was first published: changing it would hide the clothes already saved.
  constructor(name = 'atelier') {
    super(name)
    // Never edit a published version. Add this.version(n + 1) with an upgrade() instead.
    this.version(1).stores({
      garments: 'id, status, categoryId, subcategoryId, roleId, locationId, updatedAt',
      garmentImages: 'id, garmentId, kind', blobs: 'id',
      categories: 'id, sort', subcategories: 'id, categoryId, sort',
      labels: 'id, groupId', labelGroups: 'id', labelLinks: 'id, labelId, targetId, [labelId+targetId]',
      customFields: 'id', customFieldValues: 'id, fieldId, garmentId, [fieldId+garmentId]',
      collections: 'id', collectionItems: 'id, collectionId, garmentId', smartCollections: 'id',
      roles: 'id, sort', locations: 'id',
      outfits: 'id, updatedAt', outfitItems: 'id, outfitId, garmentId', outfitCollections: 'id',
      feedback: 'id, createdAt', wearEvents: 'id, date, outfitId, *garmentIds',
      boards: 'id', inspiration: 'id, createdAt, externalId, *boardIds', analyses: 'id, imageId',
      wishlists: 'id', wishlistItems: 'id, wishlistId', comparisons: 'id', recommendations: 'id, key',
      capsules: 'id', events: 'id, date, outfitId, externalId', trips: 'id, start', packing: 'id, tripId',
      maintenance: 'id, garmentId, due', aiJobs: 'id, state, cacheKey', aiUsage: 'id, createdAt', corrections: 'id, field',
      formulas: 'id', challenges: 'id', chat: 'id, createdAt', trash: 'id, createdAt', kv: 'key',
    })
  }
}
export const SCHEMA_VERSION = 1
export const db = new WardrobeDB()
