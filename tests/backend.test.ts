import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error plain JavaScript worker
import worker, { imagePrompt, publicUrl, readProduct } from '../server/worker.js'
import { patchSettings } from '@/db/repo'
import { call, monthSpend, run, setBackendToken } from '@/ai/client'
import { classification, health, imageResult } from '@/ai/schemas'
import { classifyGarment } from '@/ai/classify'
import { supabase } from '@/lib/sync'
import { fill } from './fixtures'
const env = { ACCESS_TOKEN: 'a-long-enough-token', ALLOWED_ORIGINS: 'https://me.github.io', ANTHROPIC_API_KEY: 'k', OPENAI_API_KEY: 'k', COST_IMAGE: '0.07' }
const req = (path: string, body?: object, token = env.ACCESS_TOKEN, origin = 'https://me.github.io') => new Request(`https://b.dev${path}`, { method: body ? 'POST' : 'GET', headers: { origin, authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) })
afterEach(() => vi.unstubAllGlobals())
describe('backend', () => {
  it('needs the access code', async () => { expect((await worker.fetch(req('/health', undefined, 'bad'), env)).status).toBe(401); expect((await worker.fetch(req('/health'), { ...env, ACCESS_TOKEN: '' })).status).toBe(503) })
  it('only answers allowed sites', async () => { expect((await worker.fetch(req('/health', undefined, env.ACCESS_TOKEN, 'https://evil.com'), env)).headers.get('access-control-allow-origin')).toBeNull() })
  it('reports what is configured, never the keys', async () => { const r = await worker.fetch(req('/health'), { ...env, ANTHROPIC_API_KEY: 'sk-secret' }); const t = await r.text(); expect(t).not.toContain('sk-secret'); expect(health.parse(JSON.parse(t))).toMatchObject({ capabilities: { image: true, pinterest: false }, costs: { image_catalog: 0.07 } }) })
  it('answers 501 for a provider that is missing', async () => { expect((await worker.fetch(req('/v1/classify', { image: 'data:image/png;base64,AA==', types: [], roles: [] }), { ...env, ANTHROPIC_API_KEY: '' })).status).toBe(501) })
  it('refuses private addresses', () => { for (const u of ['http://shop.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://10.0.0.1', 'https://[::1]/', 'https://a.internal/', 'https://u:p@x.com', 'https://x.com:8443']) expect(() => publicUrl(u)).toThrow(); expect(publicUrl('https://shop.com/a').hostname).toBe('shop.com') })
  it('reads product data', () => expect(readProduct('<script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Wool &amp; silk blazer","brand":{"name":"X"},"image":["/a.jpg"],"offers":{"price":"1,299.00","priceCurrency":"MXN"}}]}</script>', 'https://s.com/p')).toMatchObject({ name: 'Wool & silk blazer', brand: 'X', price: 1299, currency: 'MXN', image: 'https://s.com/a.jpg' }))
  it('image prompts protect the garment and the person', () => { expect(imagePrompt({ mode: 'catalog', wrinkles: 0.9 })).toMatch(/no person.*no mannequin.*Keep the garment exactly/s); expect(imagePrompt({ mode: 'tryon' })).toMatch(/Do not change the face, body shape/) })
})
describe('free provider (Workers AI, simulated)', () => {
  const free = (ai: unknown) => ({ ACCESS_TOKEN: env.ACCESS_TOKEN, ALLOWED_ORIGINS: env.ALLOWED_ORIGINS, AI: { run: ai } }), P = 'data:image/jpeg;base64,/9j/AA=='
  it('needs no keys', async () => { expect(health.parse(await (await worker.fetch(req('/health'), free(vi.fn()))).json())).toMatchObject({ free: { vision: true, image: true }, capabilities: { classify: true, image: true, chat: false } }) })
  it('describes a garment and drops what it invents', async () => { const ai = vi.fn(async () => ({ response: '```json\n{"name":"Blusa blanca","type":"sub-blouse","role":"nope","color":"white","pattern":"Solid","details":"round collar","formality":9}\n```' })); const r = classification.parse(await (await worker.fetch(req('/v1/classify', { image: P, types: [{ id: 'sub-blouse', name: 'Blusa' }], roles: [{ id: 'r1', name: 'x' }] }), free(ai))).json()); expect(r).toMatchObject({ name: 'Blusa blanca', subcategoryId: { value: 'sub-blouse' }, details: { value: 'round collar' }, formality: { value: 5 }, pattern: { value: 'solid' } }); expect(r.roleId ?? null).toBeNull(); expect(r.primaryColor ?? null).toBeNull() })
  it('sends the photo and the description to the image model', async () => {
    let f!: FormData, model = ''; const ai = vi.fn(async (m: string, i: { multipart: { body: ReadableStream; contentType: string } }) => { model = m; f = await new Response(i.multipart.body, { headers: { 'content-type': i.multipart.contentType } }).formData(); return { image: '/9j/4AAQ' } })
    const r = await worker.fetch(req('/v1/image-edit', { images: [P, P], mode: 'catalog', quality: 'fast', instructions: 'round collar', garment: { type: 'Blouse', details: 'three pearl buttons' } }), free(ai)); expect(imageResult.parse(await r.json()).image).toBe('data:image/jpeg;base64,/9j/4AAQ'); expect(model).toContain('klein-4b'); expect(f.get('input_image_1')).toBeInstanceOf(Blob); expect(f.get('prompt')).toMatch(/three pearl buttons.*pure white background.*no person/s); expect(f.get('prompt')).toContain('round collar')
  })
  it('says when the day is used up, and never falls back to a paid service', async () => { const out = vi.fn(); vi.stubGlobal('fetch', out); const r = await worker.fetch(req('/v1/image-edit', { images: [P], mode: 'premium' }), free(async () => { throw new Error('3036: you have used up your daily free allocation of 10,000 neurons') })); expect(r.status).toBe(429); expect(out).not.toHaveBeenCalled() })
  it('the front page links back without showing the code', async () => { const x = await (await worker.fetch(new Request('https://ovnis-ia.me.workers.dev/'), free(vi.fn()))).text(); expect(x).toContain('b=https%3A%2F%2Fovnis-ia.me.workers.dev'); expect(x).not.toContain(env.ACCESS_TOKEN) })
})
describe('client', () => {
  const H = health.parse({ ok: true, provider: { vision: 'v', image: 'i' }, capabilities: { classify: true, look: true, chat: true, image: true, pinterest: false, fetch: true }, costs: { image_catalog: 0.5 } })
  beforeEach(async () => { await fill(); await patchSettings({ backendUrl: 'https://b.dev', localOnly: false }); await setBackendToken('t') })
  it('sends nothing in local-only mode', async () => { const f = vi.fn(); vi.stubGlobal('fetch', f); await patchSettings({ localOnly: true }); await expect(call('/x', imageResult)).rejects.toMatchObject({ code: 'local_only' }); await expect(run('image_catalog', '/x', imageResult, {}, { h: H })).rejects.toMatchObject({ code: 'local_only' }); expect(f).not.toHaveBeenCalled() })
  it('tells a used-up day apart from other errors', async () => { vi.stubGlobal('fetch', async () => Response.json({ error: 'x' }, { status: 429 })); await expect(call('/x', imageResult)).rejects.toMatchObject({ code: 'quota' }) })
  it('reuses identical answers and respects the monthly limit', async () => { const f = vi.fn(async () => Response.json({ image: 'data:image/png;base64,AA==' })); vi.stubGlobal('fetch', f); await patchSettings({ monthlyLimit: 0.9 }); await run('image_catalog', '/x', imageResult, { a: 1 }, { h: H }); await run('image_catalog', '/x', imageResult, { a: 1 }, { h: H }); expect(f).toHaveBeenCalledTimes(1); expect(await monthSpend()).toBe(0.5); await expect(run('image_catalog', '/x', imageResult, { a: 2 }, { h: H })).rejects.toMatchObject({ code: 'limit' }) })
  it('rejects answers that do not match the schema', async () => { vi.stubGlobal('fetch', async () => Response.json({ image: 'http://x' })); await expect(call('/x', imageResult)).rejects.toMatchObject({ code: 'bad_response' }) })
  it('the classification schema has no place for brand, price or size', () => { expect(Object.keys(classification.shape)).not.toEqual(expect.arrayContaining(['brand'])); for (const k of ['brand', 'price', 'size', 'purchaseDate']) expect(k in classification.shape).toBe(false) })
  it('does not classify without a provider', async () => { const w = await fill(); await expect(classifyGarment(w, w.garment.get('t1')!, undefined)).rejects.toMatchObject({ code: 'local_only' }) })
  it('cloud copy keeps to the folder of the account', async () => { const u: string[] = []; const s = supabase('https://p.supabase.co', 'pk', (async (x: string) => { u.push(x); return Response.json({ access_token: 'a', user: { id: 'me' } }) }) as never); const c = await s.signIn('a@b.c', 'x'); await s.push(c); expect(u[1]).toBe('https://p.supabase.co/storage/v1/object/wardrobes/me/latest.zip') })
})
