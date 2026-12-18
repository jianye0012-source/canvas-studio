import { DefaultResolution } from '../../generation/ui/DefaultResolution'
import { t } from '../../platform/i18n'
import { useEscape } from '../../ui/escape'
import { IconClose } from '../../ui/icons'
import { LanguageSeg } from '../../ui/LanguageMenu'
import { PrefSwitch } from '../../ui/PrefSwitch'
import { useUi } from './uiState'

export function SettingsDialog() {
  const open = useUi((s) => s.settings)
  const comfyGestures = useUi((s) => s.comfyGestures)
  const hoverPlay = useUi((s) => s.hoverPlay)
  const edgeFlow = useUi((s) => s.edgeFlow)
  const toggle = useUi((s) => s.toggle)
  const close = () => useUi.setState({ settings: false })
  useEscape(close, open)
  if (!open) return null
  return (
    <div className="cr-dialog-mask" onClick={close}>
      <div className="cr-dialog cr-settings" onClick={(e) => e.stopPropagation()}>
        <header><b>{t('settings.title')}</b><button onClick={close}><IconClose size={16} /></button></header>
        <div className="cr-form">
          <PrefSwitch title={t('controls.comfyGestures')} desc={t('settings.comfyGesturesHint')} checked={comfyGestures} onChange={() => toggle('comfyGestures')} />
          <PrefSwitch title={t('controls.hoverPlay')} desc={t('settings.hoverPlayHint')} checked={hoverPlay} onChange={() => toggle('hoverPlay')} />
          <PrefSwitch title={t('controls.edgeFlow')} desc={t('settings.edgeFlowHint')} checked={edgeFlow} onChange={() => toggle('edgeFlow')} />
          <DefaultResolution />
          <LanguageSeg />
        </div>
      </div>
    </div>
  )
}
