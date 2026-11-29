import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { patchSelected } from '../edit'
import type { BoneAdjustments, Character, Vec3 } from '../model'
import { useDirector } from '../store'
import { SliderRow } from './fields'
import '../../styles/director3d.css'

const GROUPS = ['all', 'upperBody', 'leftArm', 'leftHand', 'rightArm', 'rightHand', 'lowerBody', 'other'] as const
type Group = (typeof GROUPS)[number]

const ZERO: Vec3 = { x: 0, y: 0, z: 0 }
const AXES = ['x', 'y', 'z'] as const

function groupOf(name: string): Group {
  const n = name.toLowerCase()
  const side = /left|(^|[_.:\s])l($|[_.\s])/.test(n) ? 'left' : /right|(^|[_.:\s])r($|[_.\s])/.test(n) ? 'right' : ''
  if (side && /thumb|index|middle|ring|pinky|finger/.test(n)) return side === 'left' ? 'leftHand' : 'rightHand'
  if (side && /clavicle|shoulder|arm|elbow|hand|wrist/.test(n)) return side === 'left' ? 'leftArm' : 'rightArm'
  if (/pelvis|hip|thigh|upleg|calf|leg|knee|foot|ankle|toe|ball/.test(n)) return 'lowerBody'
  if (/spine|chest|neck|head|waist|torso|root/.test(n)) return 'upperBody'
  return 'other'
}

export function BoneControls({ character }: { character: Character }) {
  const engine = useDirector((s) => s.engine)
  const [names, setNames] = useState<string[]>([])
  const [group, setGroup] = useState<Group>('all')
  const [bone, setBone] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void engine?.whenLoaded().then(() => live && setNames(engine.sync.boneNames(character.id)))
    return () => { live = false }
  }, [engine, character.id, character.bodyType, character.modelUrl])
  const adjustments = character.boneAdjustments ?? {}
  const current = bone ? adjustments[bone] ?? { rotation: ZERO, translation: ZERO } : null
  const set = (channel: 'rotation' | 'translation', axis: 'x' | 'y' | 'z', value: number, transient: boolean) => {
    if (!bone) return
    patchSelected<Character>('character', (ch) => {
      const all: BoneAdjustments = { ...ch.boneAdjustments }
      const prev = all[bone] ?? { rotation: ZERO, translation: ZERO }
      all[bone] = { ...prev, [channel]: { ...prev[channel], [axis]: value } }
      return { boneAdjustments: all }
    }, transient)
  }
  const reset = () => patchSelected<Character>('character', (ch) => {
    const all: BoneAdjustments = { ...ch.boneAdjustments }
    if (bone) delete all[bone]
    return { boneAdjustments: all }
  })
  const shown = names.filter((n) => group === 'all' || groupOf(n) === group)
  return (
    <div className="d3-section d3m-bones">
      <div className="d3-section-title">
        {t('d3m.bone.controls')}
        {bone && <button className="d3-link" onClick={reset}>{t('d3.reset')}</button>}
      </div>
      <div className="d3t-chips">
        {GROUPS.map((g) => <button key={g} className={group === g ? 'is-on' : ''} onClick={() => setGroup(g)}>{t(`d3m.bone.group.${g}`)}</button>)}
      </div>
      <div className="d3m-bone-list" aria-label={t('d3m.bone.list')}>
        {shown.map((n) => (
          <button key={n} className={`${bone === n ? 'is-on' : ''}${adjustments[n] ? ' is-edited' : ''}`} onClick={() => setBone(n)}>{n}</button>
        ))}
      </div>
      {!current ? <div className="d3m-hint">{t('d3m.bone.selectHint')}</div> : (
        <>
          <div className="d3-pose-head">{t('d3m.bone.rotation')}</div>
          {AXES.map((a) => <SliderRow key={`r${a}`} label={a.toUpperCase()} min={-180} max={180} value={current.rotation[a]} onChange={(v, transient) => set('rotation', a, v, transient)} />)}
          <div className="d3-pose-head">{t('d3m.bone.translation')}</div>
          {AXES.map((a) => (
            <SliderRow
              key={`t${a}`}
              label={a.toUpperCase()}
              min={-0.5}
              max={0.5}
              step={0.01}
              digits={2}
              value={current.translation[a]}
              onChange={(v, transient) => set('translation', a, v, transient)}
            />
          ))}
        </>
      )}
    </div>
  )
}
