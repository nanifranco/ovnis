import { useState } from 'react'
import { z } from 'zod'
import { db } from '@/db/db'
import { stamp } from '@/lib/id'
import { call } from '@/ai/client'
import { imageResult, pinBoards, pinPage, type Health } from '@/ai/schemas'
import { dataURLtoBlob } from '@/lib/image'
import { aiMessage } from '@/state/actions'
import { toast } from '@/state/app'
import { useW } from '@/state/data'
import { t } from '@/i18n'
import { Button, LinkButton, Note, Toggle } from '@/ui/kit'
import { addInspiration } from './inspiration'
/** Official Pinterest API v5 through the person's own backend. Boards are only read when asked. */
export function PinterestPanel({ h }: { h?: Health }) {
  const w = useW(); const [bs, setBs] = useState<z.infer<typeof pinBoards>['boards']>(), [sel, setSel] = useState<string[]>([]), [busy, setBusy] = useState('')
  const guard = async (f: () => Promise<void>) => { try { await f() } catch (e) { toast(aiMessage(e), { tone: 'error' }) } setBusy('') }
  const connect = () => guard(async () => { const { url } = await call('/pinterest/start', z.object({ url: z.string().startsWith('https://www.pinterest.com/') }), { origin: location.origin }); window.open(url, '_blank', 'noopener') })
  const load = () => guard(async () => { setBusy(t('Reading your boards…')); const r = await call('/pinterest/boards', pinBoards); setBs(r.boards); setSel(r.boards.filter((b) => w.t.boards.some((x) => x.pinterestId === b.id)).map((b) => b.id)) })
  const sync = () => guard(async () => { let n = 0; for (const id of sel) { const b = bs!.find((x) => x.id === id)!; let local = (await db.boards.filter((x) => x.pinterestId === id).first())?.id; if (!local) { const r = { ...stamp(), name: b.name, influence: 0.6, pinterestId: id, sort: Date.now() }; await db.boards.add(r); local = r.id } let next: string | null | undefined; do { const p = await call('/pinterest/pins', pinPage, { board: id, bookmark: next ?? undefined }); next = p.next; for (const pin of p.pins) { const ex = await db.inspiration.where({ externalId: `pin:${pin.id}` }).first(); if (ex) { if (!ex.boardIds.includes(local)) await db.inspiration.update(ex.id, { boardIds: [...ex.boardIds, local] }); continue } setBusy(t('Importing {x}: {n} new', { x: b.name, n })); try { const im = await call('/v1/fetch-image', imageResult, { url: pin.image }); if (await addInspiration(await dataURLtoBlob(im.image), [local], { externalId: `pin:${pin.id}`, notes: pin.title ?? undefined, sourceUrl: pin.link ?? undefined })) n++ } catch { /* this Pin has no readable image */ } } } while (next) } toast(t('{n} new Pins imported', { n })) })
  if (!h?.capabilities.pinterest) return <div className="grid gap-4"><p>{t('Connecting an account needs a Pinterest developer app and your own backend, because Pinterest does not allow sign-in from a page without one.')}</p><Note>{t('It works today without that: upload screenshots, several images at once, or a ZIP of pictures you have downloaded. Boards, palettes and recreating looks are the same.')}</Note><LinkButton to="/settings?s=ai" className="justify-self-start">{t('Open AI settings')}</LinkButton></div>
  return <div className="grid gap-4"><p>{t('Connect your account, then choose which boards to bring in. Only images the API returns can be imported.')}</p><div className="flex flex-wrap gap-2"><Button onClick={() => void connect()}>{t('Connect Pinterest')}</Button><Button v="solid" disabled={!!busy} onClick={() => void load()}>{busy || t(bs ? 'Refresh boards' : 'Show my boards')}</Button><Button onClick={() => void guard(async () => { await call('/pinterest/disconnect', z.object({ ok: z.boolean() }), {}); setBs(undefined); toast(t('Pinterest disconnected. What you imported stays here.')) })}>{t('Disconnect')}</Button></div>{bs && <div>{bs.map((b) => <Toggle key={b.id} label={b.name} hint={b.pins != null ? t('{n} Pins', { n: b.pins }) : undefined} checked={sel.includes(b.id)} onChange={(v) => setSel(v ? [...sel, b.id] : sel.filter((x) => x !== b.id))} />)}<Button v="solid" className="mt-3" disabled={!sel.length || !!busy} onClick={() => void sync()}>{busy || t('Import new Pins')}</Button></div>}</div>
}
