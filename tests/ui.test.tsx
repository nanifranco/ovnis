// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLang, t } from '@/i18n'
import { es } from '@/i18n/es'
import { Rating, TagInput, Toggle } from '@/ui/kit'
// @ts-expect-error plain script
import { keys } from '../scripts/i18n-keys.mjs'
afterEach(() => { cleanup(); setLang('en') })
describe('components', () => {
  it('tag input adds once and removes', () => { const f = vi.fn(); render(<TagInput label="Tags" value={['a']} onChange={f} />); const i = screen.getByLabelText('Tags'); fireEvent.change(i, { target: { value: 'b' } }); fireEvent.keyDown(i, { key: 'Enter' }); expect(f).toHaveBeenCalledWith(['a', 'b']); fireEvent.change(i, { target: { value: 'A' } }); fireEvent.keyDown(i, { key: 'Enter' }); expect(f).toHaveBeenCalledTimes(1); fireEvent.click(screen.getByLabelText('Remove a')); expect(f).toHaveBeenLastCalledWith([]) })
  it('rating and toggle report changes', () => { const r = vi.fn(), g = vi.fn(); render(<><Rating label="Stars" value={3} onChange={r} /><Toggle label="On" checked={false} onChange={g} /></>); fireEvent.click(screen.getByLabelText('Stars: 3')); expect(r).toHaveBeenCalledWith(undefined); fireEvent.click(screen.getByLabelText('On')); expect(g).toHaveBeenCalledWith(true) })
})
describe('languages', () => {
  it('every string the code asks for has a Spanish version with the same variables', () => { const miss = (keys() as string[]).filter((k) => !(k in es)); expect(miss).toEqual([]); const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(); expect(Object.entries(es).filter(([k, v]) => ph(k) !== ph(v))).toEqual([]) })
  it('translates nested values', () => { setLang('es'); expect(t('A neutral palette of {colors}.', { colors: '~black, ~grey' })).toBe('Una paleta neutra de negro, gris.') })
})
