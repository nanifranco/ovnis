import type { WardrobeDB } from './db'
import type { Slot } from './types'

type S = [key: string, name: string, slot: Slot, formality: number, tMin: number, tMax: number, exclude?: 1]
/** Built-in vocabulary. It describes kinds of clothing and is never wardrobe content. */
export const TAXONOMY: [string, string, S[]][] = [
  ['tops', 'Tops', [
    ['tshirt', 'T-shirts', 'top', 1.5, 12, 40], ['blouse', 'Blouses', 'top', 3.5, 12, 32], ['shirt', 'Shirts', 'top', 3.3, 10, 30], ['tank', 'Tank tops', 'top', 1.5, 20, 42], ['polo', 'Polos', 'top', 2.5, 14, 34], ['bodysuit', 'Bodysuits', 'top', 2.5, 12, 34],
    ['knitwear', 'Knitwear', 'top', 3, -8, 18], ['sweater', 'Sweaters', 'top', 2.5, -10, 17], ['cardigan', 'Cardigans', 'midlayer', 2.7, 2, 21], ['sweatshirt', 'Sweatshirts', 'top', 1.3, -2, 18], ['hoodie', 'Hoodies', 'top', 1, -2, 18]]],
  ['bottoms', 'Bottoms', [
    ['jeans', 'Jeans', 'bottom', 2, -8, 27], ['trousers', 'Trousers', 'bottom', 3.3, -6, 30], ['shorts', 'Shorts', 'bottom', 1.3, 21, 42], ['skirt', 'Skirts', 'bottom', 3, 10, 36], ['leggings', 'Leggings', 'bottom', 1, -6, 24], ['tailored', 'Tailored pants', 'bottom', 4, -6, 29]]],
  ['fullbody', 'Full body', [
    ['dress', 'Dresses', 'fullbody', 3.5, 13, 38], ['jumpsuit', 'Jumpsuits', 'fullbody', 3, 12, 33], ['set', 'Matching sets', 'fullbody', 3, 10, 32], ['suit', 'Suits', 'fullbody', 4.6, 2, 27]]],
  ['outerwear', 'Outerwear', [
    ['blazer', 'Blazers', 'outer', 4, 8, 24], ['jacket', 'Jackets', 'outer', 2.2, 4, 20], ['coat', 'Coats', 'outer', 3.6, -20, 12], ['trench', 'Trench coats', 'outer', 3.7, 5, 19], ['vest', 'Vests', 'midlayer', 3, 6, 22], ['leather', 'Leather jackets', 'outer', 2.5, 4, 18], ['rainwear', 'Rainwear', 'outer', 1.8, 2, 22]]],
  ['shoes', 'Shoes', [
    ['sneakers', 'Sneakers', 'shoes', 1.6, -4, 38], ['loafers', 'Loafers', 'shoes', 3.5, 3, 31], ['boots', 'Boots', 'shoes', 3, -20, 18], ['heels', 'Heels', 'shoes', 4.3, 8, 36], ['flats', 'Flats', 'shoes', 3, 8, 34], ['sandals', 'Sandals', 'shoes', 2, 21, 45], ['athletic', 'Athletic shoes', 'shoes', 1, -4, 38]]],
  ['accessories', 'Accessories', [
    ['handbag', 'Handbags', 'bag', 3.3, -50, 60], ['backpack', 'Backpacks', 'bag', 1.5, -50, 60], ['beltacc', 'Belts', 'belt', 3, -50, 60], ['watch', 'Watches', 'jewelry', 3.2, -50, 60], ['necklace', 'Necklaces', 'jewelry', 3.2, -50, 60], ['earrings', 'Earrings', 'jewelry', 3.2, -50, 60], ['ring', 'Rings', 'jewelry', 3, -50, 60], ['bracelet', 'Bracelets', 'jewelry', 3, -50, 60],
    ['scarf', 'Scarves', 'scarf', 3, -30, 15], ['hat', 'Hats', 'headwear', 2, -30, 45], ['sunglasses', 'Sunglasses', 'eyewear', 2.5, 12, 60], ['hairacc', 'Hair accessories', 'other', 2.5, -50, 60], ['tie', 'Ties', 'other', 4.5, -50, 60]]],
  ['additional', 'Additional', [
    ['sportswear', 'Sportswear', 'other', 1, -5, 40, 1], ['swimwear', 'Swimwear', 'other', 1, 24, 50, 1], ['sleepwear', 'Sleepwear', 'other', 1, -50, 60, 1], ['loungewear', 'Loungewear', 'other', 1, -50, 60, 1], ['underwear', 'Underwear', 'other', 1, -50, 60, 1], ['special', 'Special occasion clothing', 'fullbody', 5, 8, 34]]],
]
export const ROLES: [string, string, string][] = [
  ['core', 'Core basics', 'Simple, versatile foundations that combine with many other pieces.'],
  ['elevated', 'Elevated basics', 'Versatile pieces with refined material, construction or subtle detail.'],
  ['statement', 'Statement pieces', 'Distinctive pieces that become the focal point of an outfit.'],
  ['complementary', 'Complementary pieces', 'Pieces that support, layer or complete an outfit.'],
  ['occasion', 'Occasion pieces', 'Pieces kept mainly for specific events.'],
  ['functional', 'Functional pieces', 'Pieces chosen for a practical purpose such as sport or weather.'],
  ['unclassified', 'Unclassified', 'Pieces that have no role yet.'],
]
export const catId = (k: string) => `cat-${k}`
export const subId = (k: string) => `sub-${k}`
export const roleId = (k: string) => `role-${k}`

export async function seed(db: WardrobeDB) {
  if (await db.kv.get('seeded')) return
  const t = Date.now(); const base = { createdAt: t, updatedAt: t }
  await db.transaction('rw', [db.categories, db.subcategories, db.roles, db.kv], async () => {
    if (await db.kv.get('seeded')) return
    await db.categories.bulkPut(TAXONOMY.map(([k, name], i) => ({ ...base, id: catId(k), name, sort: i, builtin: true })))
    await db.subcategories.bulkPut(TAXONOMY.flatMap(([c, , subs], ci) => subs.map(([k, name, slot, formality, tempMin, tempMax, ex], i) => ({ ...base, id: subId(k), categoryId: catId(c), name, slot, formality, tempMin, tempMax, exclude: !!ex, sort: ci * 100 + i, builtin: true }))))
    await db.roles.bulkPut(ROLES.map(([key, name, description], i) => ({ ...base, id: roleId(key), key, name, description, sort: i })))
    await db.kv.put({ key: 'seeded', value: t })
  })
}
