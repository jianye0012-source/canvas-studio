import { create } from 'zustand'

import { readPref, writePref } from '../platform/gateway/userStore'
import { t } from '../platform/i18n'

const PREF = 'director-precise'

/** Precise mode: a render also takes the screenshot's outline sheet, so people and props keep their size and place. Off, the white model is a loose reference. */
export const usePrecise = create<{ precise: boolean }>(() => ({ precise: false }))

void readPref<boolean>(PREF, false).then((precise) => usePrecise.setState({ precise: precise === true }))

export const isPrecise = () => usePrecise.getState().precise

export function PreciseToggle() {
  const precise = usePrecise((s) => s.precise)
  const set = (next: boolean) => {
    usePrecise.setState({ precise: next })
    void writePref(PREF, next)
  }
  return (
    <label className="d3-precise" title={t('d3g.preciseHint')}>
      <input type="checkbox" checked={precise} onChange={(e) => set(e.target.checked)} />
      {t('d3g.precise')}
    </label>
  )
}
