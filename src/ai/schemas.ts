import { z } from 'zod'
const conf = z.number().min(0).max(1)
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const guess = <T extends z.ZodType>(v: T) => z.object({ value: v.nullable(), confidence: conf }).nullish()
export const classification = z.object({
  name: z.string().max(80), subcategoryId: guess(z.string()), primaryColor: guess(hex), secondaryColors: guess(z.array(hex).max(4)), pattern: guess(z.string()), texture: guess(z.string()), material: guess(z.string()), fit: guess(z.string()), silhouette: guess(z.string()), neckline: guess(z.string()), sleeve: guess(z.string()), length: guess(z.string()),
  aesthetics: guess(z.array(z.string()).max(6)), formality: guess(z.number().min(1).max(5)), femininity: guess(z.number().min(1).max(5)), prominence: guess(z.number().min(1).max(5)), versatility: guess(z.number().min(1).max(5)), seasons: guess(z.array(z.enum(['spring', 'summer', 'autumn', 'winter']))), occasions: guess(z.array(z.string()).max(6)), roleId: guess(z.string()),
  details: guess(z.string().max(800)), roleReason: z.string().max(400).nullish(), labels: z.array(z.string()).max(8).nullish(), combinations: z.string().max(400).nullish(), uncertain: z.array(z.string()).nullish(),
})
export type Classification = z.infer<typeof classification>
export const lookAnalysis = z.object({
  pieces: z.array(z.object({ subcategoryId: z.string().nullish(), slot: z.enum(['top', 'midlayer', 'bottom', 'fullbody', 'outer', 'shoes', 'bag', 'belt', 'jewelry', 'headwear', 'scarf', 'eyewear', 'other']), color: hex.nullish(), description: z.string().max(160).nullish(), confidence: conf.nullish() })).max(12),
  aesthetics: z.array(z.string()).max(6), formality: z.number().min(1).max(5).nullish(), silhouettes: z.array(z.string()).max(5).nullish(), techniques: z.array(z.string()).max(6).nullish(), textures: z.array(z.string()).max(6).nullish(), notes: z.string().max(400).nullish(),
})
export const imageResult = z.object({ image: z.string().startsWith('data:image/'), warnings: z.array(z.string()).nullish(), cost: z.number().nullish() })
export const chatResult = z.object({ text: z.string(), outfits: z.array(z.array(z.string())).max(10).nullish(), garmentIds: z.array(z.string()).nullish(), action: z.object({ kind: z.enum(['generate', 'filter', 'create_collection', 'apply_label', 'schedule', 'wishlist']), label: z.string(), payload: z.record(z.string(), z.unknown()) }).nullish() })
export const health = z.object({ ok: z.literal(true), provider: z.object({ vision: z.string().nullish(), image: z.string().nullish() }), capabilities: z.object({ classify: z.boolean(), look: z.boolean(), chat: z.boolean(), image: z.boolean(), pinterest: z.boolean(), fetch: z.boolean(), pick: z.boolean().default(false) }), free: z.object({ vision: z.boolean(), image: z.boolean() }).default({ vision: false, image: false }), costs: z.record(z.string(), z.number()).default({}), currency: z.string().default('USD') })
export type Health = z.infer<typeof health>
export const pageResult = z.object({ name: z.string().nullish(), brand: z.string().nullish(), price: z.number().nullish(), currency: z.string().nullish(), image: z.string().nullish(), reference: z.string().nullish(), url: z.string().nullish(), color: z.string().nullish(), material: z.string().nullish() })
export const pinBoards = z.object({ boards: z.array(z.object({ id: z.string(), name: z.string(), pins: z.number().nullish() })) })
export const pinPage = z.object({ pins: z.array(z.object({ id: z.string(), image: z.string(), title: z.string().nullish(), link: z.string().nullish() })), next: z.string().nullish() })
export const pickResult = z.object({ picks: z.array(z.object({ n: z.number().int().min(0), why: z.string().max(240) })).max(6) })
