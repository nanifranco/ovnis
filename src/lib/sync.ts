/** Optional cloud copy: one ZIP snapshot per account in a private Supabase bucket. The local database stays the source of truth. */
import { makeBackup, readBackup, type ParsedBackup } from '@/db/backup'
export interface CloudSession { token: string; userId: string; email: string }
export interface SyncAdapter { signIn(email: string, password: string): Promise<CloudSession>; lastSaved(s: CloudSession): Promise<string | undefined>; push(s: CloudSession): Promise<void>; pull(s: CloudSession): Promise<ParsedBackup>; remove(s: CloudSession): Promise<void> }
export function supabase(url: string, key: string, f: typeof fetch = (...a) => fetch(...a)): SyncAdapter {
  const root = url.replace(/\/$/, ''), path = (s: CloudSession) => `wardrobes/${s.userId}/latest.zip`; const H = (t?: string) => ({ apikey: key, authorization: `Bearer ${t ?? key}` })
  const ok = async (r: Response) => { if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error_description ?? j.msg ?? j.message ?? `HTTP ${r.status}`) } return r }
  return {
    async signIn(email, password) { const j = await (await ok(await f(`${root}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { ...H(), 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) }))).json(); return { token: j.access_token, userId: j.user.id, email } },
    async lastSaved(s) { const r = await ok(await f(`${root}/storage/v1/object/list/wardrobes`, { method: 'POST', headers: { ...H(s.token), 'content-type': 'application/json' }, body: JSON.stringify({ prefix: s.userId, limit: 10 }) })); const l = await r.json(); return l.find((x: any) => x.name === 'latest.zip')?.updated_at },
    async push(s) { await ok(await f(`${root}/storage/v1/object/${path(s)}`, { method: 'POST', headers: { ...H(s.token), 'x-upsert': 'true', 'content-type': 'application/zip' }, body: await makeBackup() })) },
    async pull(s) { return readBackup(await (await ok(await f(`${root}/storage/v1/object/authenticated/${path(s)}`, { headers: H(s.token) }))).blob()) },
    async remove(s) { await ok(await f(`${root}/storage/v1/object/${path(s)}`, { method: 'DELETE', headers: H(s.token) })) },
  }
}
