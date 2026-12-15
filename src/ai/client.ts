/**
 * The app only ever talks to your own backend (server/worker.js). Provider keys live there.
 * Nothing is sent unless a backend is set and local-only mode is off.
 */
import type { z } from 'zod'
import { db } from '@/db/db'
import { uid } from '@/lib/id'
import type { Settings } from '@/db/types'
import * as S from './schemas'

export type Operation = 'classify' | 'look' | 'chat' | 'image_catalog' | 'image_premium' | 'image_model' | 'image_tryon'
export type AIErrorCode = 'local_only' | 'no_backend' | 'limit' | 'consent' | 'offline' | 'auth' | 'unsupported' | 'bad_response' | 'quota' | 'server'
export class AIError extends Error { constructor(public code: AIErrorCode, detail = '') { super(detail || code) } }
const settings = async () => (await db.kv.get('settings'))?.value as Settings | undefined
const secrets = async () => ((await db.kv.get('secrets'))?.value ?? {}) as { backendToken?: string }
export const setBackendToken = (t: string) => db.kv.put({ key: 'secrets', value: { backendToken: t } })
export async function call<T extends z.ZodType>(path: string, schema: T, body?: unknown): Promise<z.infer<T>> {
  const s = await settings(); if (!s?.backendUrl) throw new AIError('no_backend'); if (s.localOnly) throw new AIError('local_only'); if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new AIError('offline')
  let r: Response; try { r = await fetch(s.backendUrl.replace(/\/$/, '') + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${(await secrets()).backendToken ?? ''}` }, body: body === undefined ? undefined : JSON.stringify(body) }) } catch { throw new AIError('server', 'The backend did not answer.') }
  if (r.status === 401 || r.status === 403) throw new AIError('auth'); if (r.status === 501) throw new AIError('unsupported'); if (r.status === 429) throw new AIError('quota'); const j = await r.json().catch(() => null); if (!r.ok) throw new AIError('server', (j as any)?.error ?? `HTTP ${r.status}`)
  const p = schema.safeParse(j); if (!p.success) throw new AIError('bad_response', p.error.issues.slice(0, 2).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')); return p.data
}
export const checkHealth = () => call('/health', S.health)
export const costOf = (h: Health | undefined, op: Operation) => h?.costs[op]
type Health = S.Health
export async function monthSpend(): Promise<number> { const d = new Date(); const from = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); return (await db.aiUsage.where('createdAt').aboveOrEqual(from).toArray()).reduce((a, u) => a + (u.cached ? 0 : u.cost ?? 0), 0) }
const digest = async (v: unknown) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(v))))].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
/** Runs one paid operation: checks the limit, reuses an identical earlier answer, records what was spent. */
export async function run<T extends z.ZodType>(op: Operation, path: string, schema: T, body: Record<string, unknown>, o: { h: Health; images?: number; fresh?: boolean; targetId?: string; /** Keep the answer for reuse. Off for pictures that are stored with the garment anyway. */ keep?: boolean }): Promise<z.infer<T>> {
  const s = await settings(); if (s?.localOnly) throw new AIError('local_only'); const key = await digest([op, body, o.h.provider])
  const hit = o.fresh ? undefined : await db.aiJobs.where({ cacheKey: key }).filter((j) => j.state === 'done').first()
  if (hit) { const p = schema.safeParse(hit.result); if (p.success) { await db.aiUsage.add({ id: uid(), createdAt: Date.now(), operation: op, provider: 'cache', images: 0, cached: true }); return p.data } }
  const cost = costOf(o.h, op) ?? 0; if (s?.monthlyLimit != null && (await monthSpend()) + cost > s.monthlyLimit) throw new AIError('limit')
  const now = Date.now(), id = uid(); await db.aiJobs.add({ id, createdAt: now, updatedAt: now, kind: op, state: 'running', cacheKey: key, targetId: o.targetId })
  try {
    const r = await call(path, schema, body); const image = op.startsWith('image')
    await db.aiJobs.update(id, o.keep === false ? { state: 'done', updatedAt: Date.now(), cacheKey: undefined } : { state: 'done', updatedAt: Date.now(), result: r })
    await db.aiUsage.add({ id: uid(), createdAt: Date.now(), operation: op, provider: (image ? o.h.provider.image : o.h.provider.vision) ?? '?', cost: (r as any)?.cost ?? cost, currency: o.h.currency, images: o.images ?? 0, cached: false }); return r
  } catch (e) { await db.aiJobs.update(id, { state: 'failed', error: (e as Error).message, updatedAt: Date.now() }); throw e }
}
