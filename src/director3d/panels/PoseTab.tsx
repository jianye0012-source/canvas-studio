import { t } from '../../platform/i18n'
import { patchSelected } from '../edit'
import { cloneAngles, DEFAULT_JOINT_ANGLES, type Character, type JointAngles } from '../model'
import { POSE_IDS, POSE_SECTIONS, POSES } from '../presets'
import { BoneControls } from './BoneControls'
import { SliderRow } from './fields'

export function PoseTab({ character }: { character: Character }) {
  const a = character.jointAngles
  const set = (joint: keyof JointAngles, key: string, value: number, transient: boolean) => {
    patchSelected<Character>('character', (c) => ({ jointAngles: { ...cloneAngles(c.jointAngles), [joint]: { ...c.jointAngles[joint], [key]: value } }, pose: 'custom' }), transient)
  }
  const preset = (id: keyof typeof POSES) => patchSelected<Character>('character', () => ({ jointAngles: cloneAngles(POSES[id]), pose: id }))
  if (character.samSkinnedMesh) return <div className="d3-pose"><BoneControls character={character} /></div>
  return (
    <div className="d3-pose">
      <div className="d3-section">
        <div className="d3-section-title">{t('d3.posePresets')}</div>
        <div className="d3-pose-grid">
          {POSE_IDS.map((id) => <button key={id} className={character.pose === id ? 'is-on' : ''} onClick={() => preset(id)}>{t(`d3.pose.${id}`)}</button>)}
        </div>
      </div>
      <div className="d3-section">
        <div className="d3-section-title">
          {t('d3.poseAdjust')}
          <button className="d3-link" onClick={() => patchSelected<Character>('character', () => ({ jointAngles: cloneAngles(DEFAULT_JOINT_ANGLES), pose: 'stand' }))}>{t('d3.reset')}</button>
        </div>
        {POSE_SECTIONS.map((section) => (
          <div key={section.id} className="d3-pose-group">
            <div className="d3-pose-head">{t(`d3.joint.${section.id}`)}</div>
            {section.sliders.map((row, side) => (
              <div key={side}>
                {section.sides && <div className="d3-pose-side">{t(side ? 'd3.right' : 'd3.left')}</div>}
                {row.map((s) => (
                  <SliderRow key={`${s.joint}.${s.key}`} label={t(`d3.axis.${section.id}.${s.key}`)} min={s.min} max={s.max} value={(a[s.joint] as Record<string, number>)[s.key]}
                    onChange={(v, transient) => set(s.joint, s.key, v, transient)} />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
      <BoneControls character={character} />
    </div>
  )
}
