import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'

import { t } from '../../platform/i18n'
import type { Op } from '../../tools/ops'
import { useReel, type ReelNode } from '../../canvas/store'
import { atLeast, defaultResolution, RESOLUTION_FLOOR } from '../defaults'
import type { ImageSettings } from '../settings'
import { IconCube, IconPerson } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { IconBadge, IconFace, IconFill, IconGrid, IconGrid9, IconLight, IconPanorama, IconPortrait, IconPreset, IconProduct, IconRewind, IconStoryboard } from './icons'

const PANORAMA = 'panorama'
const PRESET_RATIO = '16:9'

const GROUPS: [string, [string, typeof IconPreset][]][][] = [
  [
    ['story', [
      ['blocking_storyboard', IconStoryboard],
      ['storyboard', IconStoryboard],
      ['continuous_storyboard_grid_25', IconGrid9],
      ['story_beat_grid_4', IconGrid],
      ['frame_prediction_plus_3s', IconRewind],
      ['frame_prediction_minus_5s', IconRewind],
    ]],
    ['texture', [['portrait_texture_adjustment', IconPortrait], ['cinematic_lighting_correction', IconLight], ['scene_completion', IconFill]]],
  ],
  [
    ['space', [[PANORAMA, IconPanorama], ['multi_camera_grid_9', IconGrid9]]],
    ['sheet', [
      ['character_face_turnaround_3view', IconFace],
      ['character_setting_sheet', IconPerson],
      ['character_turnaround_3view', IconBadge],
      ['scene_setting_sheet', IconCube],
      ['product_setting_sheet', IconProduct],
    ]],
  ],
]

export const presetOf = (op?: Op) => (op?.type === 'scene' ? op.scene : op?.type === PANORAMA ? PANORAMA : null)

export const presetLabel = (key: string) => t(key === PANORAMA ? 'preset.panorama' : `scene.${key}`)

export const usePresetMenu = create<{ node: string | null }>(() => ({ node: null }))

export function PresetPicker({ node }: { node: ReelNode }) {
  const patch = useReel((s) => s.patch)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const asked = usePresetMenu((s) => s.node === node.id)
  useEffect(() => {
    if (!asked) return
    usePresetMenu.setState({ node: null })
    setOpen(true)
  }, [asked])
  const active = presetOf(node.data.op)
  const pick = (key: string) => {
    const resolution = atLeast((node.data.settings as ImageSettings).resolution ?? defaultResolution(), RESOLUTION_FLOOR[key])
    const settings = { ...node.data.settings, size: undefined, ratio: key === PANORAMA ? '2:1' : PRESET_RATIO, resolution }
    patch(node.id, { op: key === PANORAMA ? { type: PANORAMA } : { type: 'scene', scene: key }, settings })
    setOpen(false)
  }
  return (
    <>
      <button ref={ref} className={`cr-gen-icon${open || active ? ' is-on' : ''}`} title={t('preset.title')} aria-label={t('preset.title')} onClick={() => setOpen(!open)}>
        <IconPreset />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-preset-menu">
        {GROUPS.map((column, i) => (
          <div key={i} className="cr-preset-col">
            {column.map(([group, items]) => (
              <section key={group}>
                <h4>{t(`preset.group.${group}`)}</h4>
                {items.map(([key, Icon]) => (
                  <button key={key} className={key === active ? 'is-active' : ''} title={t(`preset.desc.${key}`)} onClick={() => pick(key)}>
                    <span className="cr-preset-icon"><Icon size={18} /></span>{presetLabel(key)}
                  </button>
                ))}
              </section>
            ))}
          </div>
        ))}
      </Popover>
    </>
  )
}
