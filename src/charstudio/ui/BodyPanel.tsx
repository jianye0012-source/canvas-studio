import { blankLook, lookInstruction, lookParams, setLook, useLook } from '../look'
import { BODY } from '../retouch'
import { applyLook, useSession } from '../session'
import { t } from '../../platform/i18n'
import { IconSpark } from '../../ui/icons'
import { Controls } from './Slider'

export function BodyPanel() {
  const busy = useSession((s) => s.busy)
  const look = useLook()
  const instruction = lookInstruction(look)
  const changed = lookParams(look) !== (look.applied ?? lookParams(blankLook()))
  return (
    <div className="cr-cs-panel">
      <div className="cr-cs-scroll">
        <h4>{t('cs.b.retouch')}</h4>
        <Controls list={BODY} values={look.body} onChange={(body) => setLook({ body })} />
      </div>
      <button className="cr-cs-go" disabled={busy || !instruction || !changed} onClick={() => void applyLook(instruction)}><IconSpark size={14} />{t('cs.generate')}</button>
    </div>
  )
}