import type { KeyboardEvent } from 'react'

import { t } from '../../platform/i18n'
import { stroke } from '../../ui/icons'
import { CAMERA_FIELDS, GEAR, gearLabel, gearOf, type CameraField, type CameraPick } from '../camera'
import { PickerFrame } from './frame'
import { patchOwn, type Owner } from './owner'

const AUTO = 'auto'

type Value = string | number

const IconBody = ({ size = 40 }: { size?: number }) => stroke(size, <><path d="M3 6.5h3l1.5-2h5l1.5 2h3v9H3z" /><circle cx="10" cy="10.8" r="2.8" /></>)
const IconGlass = ({ size = 40 }: { size?: number }) => stroke(size, <><circle cx="10" cy="10" r="7" /><circle cx="10" cy="10" r="4.2" /><circle cx="10" cy="10" r="1.6" /></>)

const caption = (field: CameraField, v: Value) => (v === AUTO ? t('dir.auto') : gearLabel(field, v))

function Face({ field, value, index, ghost }: { field: CameraField; value: Value; index: number; ghost?: boolean }) {
  if (value === AUTO) return <b className="cr-dir-auto">{t('dir.auto')}</b>
  if (field === 'focal') return <b>{value}</b>
  if (ghost && (field === 'body' || field === 'lens')) return <span>{value}</span>
  if (field === 'aperture') return <i className="cr-lens-iris" style={{ borderWidth: `${4 + index * 2}px` }} />
  return field === 'body' ? <IconBody /> : <IconGlass />
}

function Wheel({ field, value, onChange }: { field: CameraField; value: Value; onChange: (v: Value) => void }) {
  const list: Value[] = [AUTO, ...GEAR[field].map((g) => g.id)]
  const at = Math.max(0, list.indexOf(value))
  const near = (d: number) => (at + d + list.length) % list.length
  const step = (d: number) => onChange(list[near(d)])
  const keys = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (!d) return
    e.preventDefault()
    step(d)
  }
  const note = gearOf(field, value) && t(`dir.gear.${field}.${String(value).replace(/\W/g, '-')}`)
  return (
    <div className="cr-lens-wheel cr-dir-wheel" onWheel={(e) => step(e.deltaY > 0 ? 1 : -1)}>
      <button className="cr-lens-ghost" tabIndex={-1} title={caption(field, list[near(-1)])} onClick={() => step(-1)}><Face field={field} value={list[near(-1)]} index={near(-1) - 1} ghost /></button>
      <div className={`cr-lens-card${value === AUTO ? '' : ' is-set'}`} role="spinbutton" tabIndex={0} aria-label={t(`dir.camera.${field}`)} aria-valuetext={caption(field, value)} onKeyDown={keys}>
        <small>{t(`dir.camera.${field}`)}</small>
        <Face field={field} value={value} index={at - 1} />
      </div>
      <button className="cr-lens-ghost" tabIndex={-1} title={caption(field, list[near(1)])} onClick={() => step(1)}><Face field={field} value={list[near(1)]} index={near(1) - 1} ghost /></button>
      <div className="cr-lens-caption">{caption(field, value)}</div>
      <small className="cr-dir-note">{note ?? t('dir.camera.autoNote')}</small>
    </div>
  )
}

export function CameraPicker({ owner, onClose }: { owner: Owner; onClose: () => void }) {
  const current: CameraPick = owner.merged.direction.camera ?? {}
  const set = (field: CameraField, v: Value) => {
    const camera = { ...owner.own.camera, [field]: v === AUTO ? undefined : v }
    patchOwn(owner.id, { camera: CAMERA_FIELDS.some((f) => camera[f] !== undefined) ? camera : undefined })
  }
  return (
    <PickerFrame owner={owner} category="camera" onClose={onClose}>
      <div className="cr-lens-wheels cr-dir-wheels">
        {CAMERA_FIELDS.map((f) => <Wheel key={f} field={f} value={current[f] ?? AUTO} onChange={(v) => set(f, v)} />)}
      </div>
      <p className="cr-dir-hint">{t('dir.camera.hint')}</p>
    </PickerFrame>
  )
}
