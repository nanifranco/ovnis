/** Example clothes to try the app with. Public-domain photos (public/sample/LICENSE.txt), marked so they can all be removed at once. */
import { create } from 'zustand'
import { db } from '@/db/db'
import { collectGarbage, createGarment, updateGarment } from '@/db/repo'
import { addGarmentImage, compose, segment, toBlob } from './image'
import { colorFields } from './garmentcolor'
import { QUICK } from './imaging'
export const SAMPLE: [file: string, name: string, type: string, role: string][] = [
  ['rosa-palo', 'Vestido rosa palo', 'dress', 'elevated'],
  ['tejido', 'Suéter ciruela', 'knitwear', 'elevated'],
  ['cuello-alto', 'Cuello alto negro', 'knitwear', 'core'],
  ['cuadros', 'Camisa a cuadros', 'shirt', 'core'],
  ['teja', 'Playera teja', 'tshirt', 'core'],
  ['rayas', 'Playera de rayas', 'tshirt', 'core'],
  ['carbon', 'Pantalón carbón', 'trousers', 'core'],
  ['estampado', 'Pantalón estampado', 'trousers', 'statement'],
  ['falda-negra', 'Falda negra', 'skirt', 'core'],
  ['falda-lapiz', 'Falda lápiz marino', 'skirt', 'elevated'],
  ['durazno', 'Chamarra durazno', 'jacket', 'statement'],
  ['olivo', 'Chamarra olivo', 'jacket', 'functional'],
  ['abrigo', 'Abrigo negro', 'coat', 'core'],
  ['botines', 'Botines café', 'boots', 'core'],
  ['tenis', 'Tenis negros', 'sneakers', 'core'],
  ['flats', 'Flats blancos', 'flats', 'elevated'],
  ['gorra', 'Gorra de piel', 'hat', 'complementary'],
]
export const useSample = create<{ n?: number }>(() => ({}))
const HOSTS = [`${import.meta.env.BASE_URL}sample/`, 'https://raw.githubusercontent.com/nanifranco/ovnis/main/public/sample/']
/** The site first; while a new version is being published it can be incomplete, so the repository is the second chance. */
async function photoOf(file: string): Promise<File> {
  for (const h of HOSTS) try { const r = await fetch(`${h}${file}.jpg`); const b = r.ok ? await r.blob() : undefined; if (b && b.size > 5000) return new File([b], `${file}.jpg`, { type: 'image/jpeg' }) } catch { /* next one */ }
  throw new Error('download')
}
/** Adds the ones that are missing. One that fails does not stop the rest. */
export async function addSample(): Promise<{ failed: number; why?: string }> {
  if (useSample.getState().n != null) return { failed: 0 }; useSample.setState({ n: 0 }); let failed = 0, why: string | undefined
  try {
    for (const [i, [file, name, type, role]] of SAMPLE.entries()) {
      const key = `sample-${file}`; let id: string | undefined
      try {
        if (!(await db.garments.filter((g) => g.sample === key && !!g.preferredImageId).count())) {
          const photo = await photoOf(file); await db.garments.filter((g) => g.sample === key).delete()
          id = await createGarment({ name, sample: key, subcategoryId: `sub-${type}`, categoryId: (await db.subcategories.get(`sub-${type}`))?.categoryId, roleId: `role-${role}`, currency: 'MXN' }); const o = await addGarmentImage(id, photo, 'original')
          try { const s = await segment(photo), c = compose(s, QUICK); await updateGarment(id, colorFields(c)); if (!s.review.includes('almost_nothing')) await addGarmentImage(id, await toBlob(c, 'image/webp', 0.92), 'cutout', { source: 'local', sourceImageId: o.id, params: { ...QUICK }, review: s.review, prefer: true }) } catch { /* the photo alone is enough */ }
        }
      } catch (e) { failed++; why = (e as Error).message || (e as Error).name; if (id) await db.garments.delete(id) }
      useSample.setState({ n: i + 1 })
    }
  } finally { useSample.setState({ n: undefined }) }
  return { failed, why }
}
/** Removes the example clothes and everything that was made with them. The person's own clothes are never touched. */
export async function removeSample(): Promise<void> {
  const ids = new Set((await db.garments.filter((g) => !!g.sample).primaryKeys()) as string[]); if (!ids.size) return; const list = [...ids]
  await db.transaction('rw', db.tables, async () => {
    const outfits = [...new Set((await db.outfitItems.where('garmentId').anyOf(list).toArray()).map((x) => x.outfitId))]
    await db.outfits.bulkDelete(outfits); await db.outfitItems.where('outfitId').anyOf(outfits).delete(); await db.events.where('outfitId').anyOf(outfits).delete()
    await db.wearEvents.filter((e) => e.garmentIds.some((g) => ids.has(g))).delete(); await db.feedback.filter((e) => e.garmentIds.some((g) => ids.has(g))).delete()
    await db.garmentImages.where('garmentId').anyOf(list).delete(); await db.labelLinks.where('targetId').anyOf([...list, ...outfits]).delete(); await db.customFieldValues.where('garmentId').anyOf(list).delete(); await db.collectionItems.where('garmentId').anyOf(list).delete(); await db.maintenance.where('garmentId').anyOf(list).delete(); await db.garments.bulkDelete(list)
  }); await collectGarbage()
}
