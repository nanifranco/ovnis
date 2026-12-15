export const uid = (): string => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))
export const stamp = () => { const n = Date.now(); return { id: uid(), createdAt: n, updatedAt: n } }
export const isoDate = (d: Date | number = new Date()): string => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
export const addDays = (iso: string, n: number): string => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d) }
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5)
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const uniq = <T,>(a: T[]): T[] => [...new Set(a)]
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
