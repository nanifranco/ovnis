/** Test-only wardrobe. Nothing in src/ imports this file. */
import { db } from '@/db/db'
import { seed } from '@/db/seed'
import type { Garment } from '@/db/types'
import { loadTables } from '@/state/data'
import { Wardrobe } from '@/lib/wardrobe'
type Row = [id: string, name: string, sub: string, color: string, role: string, extra?: Partial<Garment>]
export const ROWS: Row[] = [
  ['t1', 'White tee', 'tshirt', '#F7F7F5', 'core', { price: 300, currency: 'MXN' }], ['t2', 'Silk blouse', 'blouse', '#F3EBDC', 'elevated', { femininity: 4, price: 1200, currency: 'MXN' }], ['t3', 'Navy knit', 'knitwear', '#1B2540', 'core'], ['t4', 'Red ruffle blouse', 'blouse', '#B8232F', 'statement', { prominence: 5 }],
  ['b1', 'Black trousers', 'trousers', '#121212', 'core', { price: 900, currency: 'MXN' }], ['b2', 'Blue jeans', 'jeans', '#48688F', 'core'], ['b3', 'Olive skirt', 'skirt', '#6C6B45', 'elevated'], ['d1', 'Black dress', 'dress', '#141414', 'occasion', { price: 60000, currency: 'KRW' }],
  ['o1', 'Navy blazer', 'blazer', '#1B2540', 'elevated'], ['o2', 'Camel coat', 'coat', '#C4A988', 'elevated'], ['s1', 'White sneakers', 'sneakers', '#FFFFFF', 'core', { comfort: 5 }], ['s2', 'Black loafers', 'loafers', '#121212', 'elevated', { comfort: 4 }], ['s3', 'Black heels', 'heels', '#121212', 'occasion'],
  ['a1', 'Brown bag', 'handbag', '#6B4A33', 'complementary'], ['x1', 'Gym set', 'sportswear', '#121212', 'functional'],
]
export async function fill(rows = ROWS) {
  await Promise.all(db.tables.map((t) => t.clear())); await seed(db); const subs = new Map((await db.subcategories.toArray()).map((s) => [s.id, s]))
  await db.garments.bulkAdd(rows.map(([id, name, s, primaryColor, role, e], i) => ({ id, name, primaryColor, subcategoryId: `sub-${s}`, categoryId: subs.get(`sub-${s}`)!.categoryId, roleId: `role-${role}`, status: 'available', createdAt: i, updatedAt: i, pattern: 'solid', ...e })))
  return wardrobe()
}
export const wardrobe = async () => new Wardrobe(await loadTables())
