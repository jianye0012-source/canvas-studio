import { useState } from 'react'

import { blankLook, lookInstruction, lookParams, setLook, useLook } from '../look'
import { groupColor, MAKEUP_ALPHA, MATERIALS } from '../makeup'
import { CATCHLIGHTS, EYE_LIGHT, EYE_LIGHT_KEYS, FACE_TABS, LIGHT_ALPHA, SMART } from '../retouch'
import { applyLook, useSession } from '../session'
import { t } from '../../platform/i18n'
import { IconSpark, IconWand } from '../../ui/icons'
import { Controls, StudioSlider } from './Slider'

const TABS = [...FACE_TABS.map((x) => x.id).filter((id) => id !== 'brows'), 'makeup']

const controlsOf = (id: string) => FACE_TABS.find((x) => x.id === id)!.controls

function EyeLight() {
  const look = useLook()
  const pick = (light: string) => {
    const face = Object.fromEntries(Object.entries(look.face).filter(([k]) => !EYE_LIGHT_KEYS.includes(k)))
    setLook({ light, face: light === 'none' ? face : look.light === 'none' ? { ...face, 'lightAlpha.l': LIGHT_ALPHA, 'lightAlpha.r': LIGHT_ALPHA } : look.face })
  }
  return (
    <>
      <h4>{t('cs.r.catchlight')}</h4>
      <div className="cr-cs-chips">
        {CATCHLIGHTS.map((c) => <button key={c} className={c === look.light ? 'is-active' : ''} onClick={() => pick(c)}>{t(`cs.r.light.${c}`)}</button>)}
      </div>
      {look.light !== 'none' && <Controls list={EYE_LIGHT} values={look.face} onChange={(face) => setLook({ face })} />}
    </>
  )
}

export function RetouchPanel() {
  const busy = useSession((s) => s.busy)
  const look = useLook()
  const [tab, setTab] = useState(TABS[0])
  const [group, setGroup] = useState(MATERIALS[0].key)
  const instruction = lookInstruction(look)
  const changed = lookParams(look) !== (look.applied ?? lookParams(blankLook()))
  const materials = MATERIALS.find((g) => g.key === group)!
  const color = groupColor(materials, look.colors ?? {})
  const onFace = (face: typeof look.face) => setLook({ face })

  return (
    <div className="cr-cs-panel">
      <div className="cr-cs-tabs">
        {TABS.map((k) => <button key={k} className={k === tab ? 'is-active' : ''} onClick={() => setTab(k)}>{t(k === 'eyes' ? 'p2.browsEyes' : `cs.r.tab.${k}`)}</button>)}
      </div>
      <div className="cr-cs-scroll">
        {tab === 'eyes' ? (
          <>
            <h5 className="cr-p3s-group">{t('cs.r.tab.eyes')}</h5>
            <Controls list={controlsOf('eyes')} values={look.face} onChange={onFace} />
            <EyeLight />
            <h5 className="cr-p3s-group">{t('cs.r.tab.brows')}</h5>
            <Controls list={controlsOf('brows')} values={look.face} onChange={onFace} />
          </>
        ) : tab !== 'makeup' && <Controls list={controlsOf(tab)} values={look.face} onChange={onFace} />}
        {tab === 'makeup' && (
          <>
            <h4>{t('cs.r.materials')}</h4>
            <div className="cr-cs-chips">
              {MATERIALS.map((g) => <button key={g.key} className={g.key === group ? 'is-active' : look.makeup[g.key] ? 'is-set' : ''} onClick={() => setGroup(g.key)}>{t(`cs.mg.${g.key}`)}</button>)}
            </div>
            <div className="cr-cs-chips">
              <button className={!look.makeup[group] ? 'is-active' : ''} onClick={() => { const { [group]: _, ...rest } = look.makeup; setLook({ makeup: rest }) }}>{t('cs.r.none')}</button>
              {materials.items.map((m) => (
                <button key={m} className={look.makeup[group] === m ? 'is-active' : ''} onClick={() => setLook({ makeup: { ...look.makeup, [group]: m } })}>
                  {t(`cs.mat.${m}`)}
                </button>
              ))}
            </div>
            {look.makeup[group] && materials.colors && (
              <>
                <h5>{t('p3s.makeupColor')}</h5>
                <div className="cr-p3s-swatches">
                  {materials.colors.map((c) => <button key={c} aria-pressed={c === color} title={c} style={{ background: c }} onClick={() => setLook({ colors: { ...look.colors, [group]: c } })} />)}
                </div>
              </>
            )}
            {look.makeup[group] && (
              <StudioSlider
                label={t('cs.r.strength')}
                min={0}
                value={look.strengths[group] ?? MAKEUP_ALPHA}
                onChange={(v) => setLook({ strengths: { ...look.strengths, [group]: v } })}
              />
            )}
          </>
        )}
      </div>
      <div className="cr-cs-actions">
        <button className="cr-cs-go" disabled={busy || !instruction || !changed} onClick={() => void applyLook(instruction)}><IconSpark size={14} />{t('cs.generate')}</button>
        <button
          className="cr-cs-smart"
          title={t('cs.r.smart')}
          disabled={busy}
          onClick={() => { setLook({ face: { ...look.face, ...SMART } }); void applyLook(lookInstruction(useLook.getState())) }}
        >
          <IconWand size={16} />
        </button>
      </div>
    </div>
  )
}
