import { create } from 'zustand'
import type { Health } from '@/ai/schemas'
import type { Forecast } from '@/lib/weather'
export interface Toast { id: number; text: string; action?: { label: string; run: () => void }; tone?: 'error' }
interface S {
  toasts: Toast[]; toast(text: string, o?: Omit<Toast, 'id' | 'text'>): void; dismiss(id: number): void
  assistant: boolean; search: boolean; more: boolean; set(p: Partial<Pick<S, 'assistant' | 'search' | 'more' | 'health' | 'forecast' | 'healthError' | 'cloud' | 'weatherError'>>): void
  confirm?: { title: string; body?: string; action: string; danger?: boolean; done: (ok: boolean) => void }; ask(c: { title: string; body?: string; action: string; danger?: boolean }): Promise<boolean>
  health?: Health; healthError?: string; forecast?: Forecast; weatherError?: boolean; /** The device did not give its location. */ placeGuess?: boolean; cloud?: import('@/lib/sync').CloudSession
}
let n = 0
export const useApp = create<S>((set, get) => ({
  toasts: [], assistant: false, search: false, more: false, set: (p) => set(p),
  toast(text, o) { const id = ++n; set({ toasts: [...get().toasts.slice(-2), { id, text, ...o }] }); setTimeout(() => get().dismiss(id), o?.action ? 9000 : 4200) },
  dismiss: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),
  ask: (c) => new Promise((ok) => set({ confirm: { ...c, done: (v) => { set({ confirm: undefined }); ok(v) } } })),
}))
export const toast = (text: string, o?: Omit<Toast, 'id' | 'text'>) => useApp.getState().toast(text, o)
export const ask = (c: Parameters<S['ask']>[0]) => useApp.getState().ask(c)
