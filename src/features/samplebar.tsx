import { useState } from 'react'
import { addSample, removeSample, SAMPLE, useSample } from '@/lib/sample'
import { ask, toast } from '@/state/app'
import { useW } from '@/state/data'
import { t } from '@/i18n'
import { Button } from '@/ui/kit'
/** Loads the example clothes, or removes them all once they are there. */
export function SampleBar() {
  const w = useW(), n = useSample((s) => s.n), has = w.t.garments.filter((g) => g.sample).length, own = w.t.garments.length - has, [busy, setBusy] = useState(false); if (own >= 8 && !has) return null
  const add = async () => { try { await addSample(); toast(t('The example clothes are in your closet')) } catch { toast(t('The example clothes could not be downloaded. Check your connection and try again.'), { tone: 'error' }) } }
  const del = async () => { if (!(await ask({ title: t('Remove the example clothes?'), body: t('It removes the {n} example pieces and every outfit made with them. Your own clothes stay.', { n: has }), action: t('Remove'), danger: true }))) return; setBusy(true); await removeSample(); setBusy(false); toast(t('The example clothes are gone')) }
  return <section className="mt-5 flex flex-wrap items-center justify-between gap-4 border-y border-line py-4"><p aria-live="polite" className="max-w-[56ch] text-[15px]">{n != null ? t('Preparing {n} of {m}…', { n: Math.min(n + 1, SAMPLE.length), m: SAMPLE.length }) : has ? t('You have {n} example pieces to try things out.', { n: has }) : t('Want to try it first? Load 17 example pieces and remove them whenever you like.')}</p>{n == null && <Button disabled={busy} onClick={() => void (has ? del() : add())}>{t(has ? 'Remove example clothes' : 'Load example clothes')}</Button>}</section>
}
