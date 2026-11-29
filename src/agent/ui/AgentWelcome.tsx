import { useBot } from '../bot'
import { options, PRESETS, useAgentMode, type Mode } from '../modes'
import { usePrefs } from '../prefs'
import { t } from '../../platform/i18n'
import { pickLocal } from './AgentComposer'
import { IconAgent, IconFilm, IconScript, IconWand } from '../../ui/icons'
import { IconArrowRight, IconCanvas, IconQuill } from './directorIcons'
import { RolePicker } from './DirectorRoles'
import '../../styles/agent.css'

const prefill = (text: string, mode?: Mode) => {
  useBot.setState({ draft: text })
  if (mode) useAgentMode.setState({ mode })
  setTimeout(() => document.querySelector<HTMLTextAreaElement>('.cr-agent .cr-gen-prompt')?.focus())
}

const SCENARIOS: [string, Mode, typeof IconFilm][] = [
  ['teaser', 'omni', IconFilm],
  ['castBible', 'omni', IconCanvas],
  ['pilot', 'original', IconScript],
  ['oneRoom', 'original', IconScript],
  ['chapter', 'adapt', IconQuill],
  ['coverage', 'directing', IconWand],
  ['spot', 'omni', IconFilm],
  ['songVisuals', 'omni', IconFilm],
  ['review', 'directing', IconWand],
]

const TAGS: Record<Mode, string> = { omni: 'director.mode.omni', original: 'director.mode.script', adapt: 'director.mode.script', directing: 'director.mode.directing' }

function Scenarios() {
  return (
    <div className="cr-scenarios">
      <h4>{t('agent.scene.title')}</h4>
      <div>
        {SCENARIOS.map(([id, mode, Icon]) => (
          <button key={id} aria-label={t('agent.scene.select', t(`agent.scene.${id}`))} onClick={() => prefill(t(`agent.scene.${id}.prompt`), mode)}>
            <span className="cr-scenario-head"><Icon size={16} /><i>{t(TAGS[mode])}</i></span>
            <b>{t(`agent.scene.${id}`)}</b>
            <small>{t(`agent.scene.${id}.desc`)}</small>
          </button>
        ))}
      </div>
    </div>
  )
}

export function Welcome() {
  const mode = useAgentMode((s) => s.mode)
  const showHot = usePrefs((s) => s.showHot)
  if (mode === 'original' && showHot) {
    return (
      <div className="cr-agent-empty">
        <IconQuill size={36} />
        <h3>{t('director.hotWelcome')}</h3>
        <div className="cr-hot-grid">
          {options('presets').map((name, i) => {
            const logline = options('loglines')[i]
            const pick = () => { prefill(t('director.hotPrefill', name, logline)); useAgentMode.setState({ setterOpen: { ...PRESETS[i] } }) }
            return <button key={name} title={logline} onClick={pick}><i>#{i + 1}</i>{name}</button>
          })}
        </div>
      </div>
    )
  }
  if (mode === 'directing') {
    return (
      <div className="cr-agent-empty cr-directing-empty">
        <RolePicker />
        <div className="cr-role-starters">
          <button onClick={() => prefill(t('director.start.blockingPrompt'))}><IconScript size={16} />{t('director.start.blocking')}</button>
          <button onClick={() => prefill(t('director.start.continuityPrompt'))}><IconFilm size={16} />{t('director.start.continuity')}</button>
        </div>
      </div>
    )
  }
  const starters: [typeof IconCanvas, string, () => void][] = [
    [IconCanvas, 'director.start.readCanvas', () => prefill(t('director.start.readCanvasPrompt'), 'omni')],
    [IconScript, 'director.start.fromSettings', () => useAgentMode.setState({ mode: 'original' })],
    [IconQuill, 'director.start.fromStory', () => { useAgentMode.setState({ mode: 'adapt' }); pickLocal() }],
    [IconWand, 'director.start.breakdown', () => prefill(t('director.start.breakdownPrompt'), 'omni')],
  ]
  return (
    <div className="cr-agent-empty">
      <div className="cr-agent-orb"><IconAgent /></div>
      <h3>{t('director.welcome')}</h3>
      <div className="cr-starters">
        {starters.map(([Icon, key, act]) => <button key={key} onClick={act}><Icon size={16} /><span>{t(key)}</span><IconArrowRight /></button>)}
      </div>
      <Scenarios />
    </div>
  )
}
