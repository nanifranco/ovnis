import { en } from './en'
import { es } from './es'
export type Lang = 'en' | 'es'
let lang: Lang = 'en'
export const setLang = (l: Lang) => { lang = l; if (typeof document !== 'undefined') document.documentElement.lang = l }
export const getLang = () => lang
/** Keys are the English text. A value written as "~word" is translated too; "~~{json}" is a nested sentence. */
export function t(key: string, vars?: Record<string, string | number>): string {
  if (key.startsWith('~')) key = key.slice(1)
  if (import.meta.env?.VITE_CHECK_I18N && lang === 'es' && key && !/^[A-Z]{2}$/.test(key) && !(key in es)) ((globalThis as any).__missing ??= new Set()).add(key)
  const s = lang === 'es' ? es[key] ?? key : en[key] ?? key
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => { const v = vars[k]; if (typeof v !== 'string') return v == null ? '' : typeof v === 'number' ? v.toLocaleString(locale()) : String(v); if (v.startsWith('~~')) { const r = JSON.parse(v.slice(2)); return lower(t(r.key, r.vars)) } return v.startsWith('~') ? v.split(', ').map((x) => lower(t(x))).join(', ') : v }) : s
}
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
export const tr = (r: { key: string; vars?: Record<string, string | number> }) => t(r.key, r.vars)
export const locale = () => (lang === 'es' ? 'es-MX' : 'en-US')
export const money = (n: number | undefined | null, cur = 'MXN') => (n == null ? '—' : new Intl.NumberFormat(locale(), { style: 'currency', currency: cur, maximumFractionDigits: n < 100 && n % 1 ? 2 : 0 }).format(n))
export const day = (iso: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat(locale(), o).format(new Date(iso.length === 10 ? iso + 'T12:00:00' : iso))
