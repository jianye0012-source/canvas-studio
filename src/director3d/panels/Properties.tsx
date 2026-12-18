import type { ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { SegmentCurvePanel } from '../CurveEditor'
import { patchEntity, patchSelected } from '../edit'
import { entityOf, type BodyType, type Character, type EmptyObject, type EntityRef, type Prop, type TrackProperty, type Vec3 } from '../model'
import { isLight } from '../lighting'
import { MotionTab, openTab, useMotionTab } from '../MotionTab'
import { yawLocked } from '../pathView'
import { BODIES, bodyPreset } from '../presets'
import { selectedRefs, useDirector } from '../store'
import { useTimeline } from '../timelineState'
import { CameraPanel } from './CameraPanel'
import { EnvPanel } from './EnvPanel'
import { Field, Select, SliderRow, Tabs, TextField, Toggle, Vec3Field } from './fields'
import { KeyButton, useShown } from './KeyButton'
import { PoseTab } from './PoseTab'

function Transform<T extends Character | Prop>({ entity: base, kind }: { entity: T; kind: 'character' | 'prop' }) {
  const shown = useShown()
  const entity = ((kind === 'character' ? shown.characters : shown.props) as T[]).find((e) => e.id === base.id) ?? base
  const set = (key: 'position' | 'rotation' | 'scale') => (v: Vec3, transient: boolean) => {
    const d = { x: v.x - entity[key].x, y: v.y - entity[key].y, z: v.z - entity[key].z }
    patchSelected<T>(kind, (e) => ({ [key]: key === 'scale' ? v : { x: e[key].x + d.x, y: e[key].y + d.y, z: e[key].z + d.z } }) as Partial<T>, transient)
  }
  const multi = useDirector((s) => s.selected.length > 1)
  const key = (prop: TrackProperty) => (multi ? undefined : <KeyButton id={entity.id} prop={prop} />)
  const locked = useDirector((s) => !multi && !!s.composition && yawLocked(s.composition, base.id))
  return (
    <>
      <Vec3Field label={t('d3.position')} value={entity.position} onChange={set('position')} keyButton={key('position')} />
      <Vec3Field label={t('d3.rotation')} value={entity.rotation} onChange={set('rotation')} step={1} keyButton={key('rotation')} />
      {locked && <div className="d3m-hint">{t('d3t.yawLocked')}</div>}
      <Vec3Field label={t('d3.scale')} value={entity.scale} onChange={set('scale')} step={0.05} keyButton={key('scale')} />
      <Field label={t('d3.uniformScale')}>
        <SliderRow value={entity.uniformScale} min={0.1} max={10} step={0.05} digits={2} wide
          onChange={(v, transient) => patchSelected<T>(kind, () => ({ uniformScale: v }) as Partial<T>, transient)} />
      </Field>
    </>
  )
}

/** The hex box shows the code in capitals after a fixed #, as the original's does. */
function ColorField({ kind, value }: { kind: 'character' | 'prop'; value: string }) {
  const set = (color: string, transient = false) => patchSelected<Character | Prop>(kind, () => ({ color }), transient)
  return (
    <Field label={t('d3.color')}>
      <div className="d3-color">
        <input type="color" value={value} onChange={(e) => set(e.target.value, true)} onBlur={(e) => set(e.target.value)} />
        <label className="d3-hex"><span>#</span>
          <TextField value={value.replace(/^#/, '').toUpperCase()} onChange={(v) => /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v) && set(`#${v.replace(/^#/, '')}`)} />
        </label>
      </div>
    </Field>
  )
}

function GroundSnap({ character, multi }: { character: Character; multi: boolean }) {
  const space = useDirector((s) => !!s.composition?.environment.space)
  if (!space) return null
  const set = (on: boolean) => {
    const p = character.position
    const y = on && !multi ? useDirector.getState().engine?.groundAt(p.x, p.z, p.y) : null
    if (typeof y !== 'number') return patchSelected<Character>('character', () => ({ panoramaGroundSnapEnabled: on }))
    patchEntity<Character>({ kind: 'character', id: character.id }, { panoramaGroundSnapEnabled: on, position: { ...p, y: Math.round(y * 1000) / 1000 } })
  }
  return <div className="d3-row-toggle">{t('d3.groundSnap')}<Toggle on={!!character.panoramaGroundSnapEnabled} onChange={set} /></div>
}

function CharacterPanel({ character, multi }: { character: Character; multi: number }) {
  const tab = useDirector((s) => s.tab)
  const ref: EntityRef = { kind: 'character', id: character.id }
  const motion = useMotionTab()
  const tabs = [{ id: 'attrs', label: t('d3.tabAttrs') }, { id: 'pose', label: t('d3.tabPose') }, ...(motion ? [{ id: 'motion', label: t('d3t.tabMotion') }] : [])]
  return (
    <>
      <Tabs value={tab === 'pose' || (tab === 'motion' && motion) ? tab : 'attrs'} tabs={tabs} onChange={(v) => openTab(character.id, v)} />
      {tab === 'motion' && motion ? <MotionTab targetId={character.id} /> : tab === 'pose' ? <PoseTab character={character} /> : (
        <div className="d3-props">
          {multi > 1 && <div className="d3-hint">{t('d3.multiCharacters', multi)}</div>}
          {multi < 2 && <Field label={t('d3.name')}><TextField value={character.label} onChange={(label) => patchEntity(ref, { label })} /></Field>}
          <GroundSnap character={character} multi={multi > 1} />
          <Field label={t('d3.bodyType')}>
            <Select<BodyType> value={character.bodyType} options={BODIES.map((b) => ({ value: b.id, label: t(`d3.body.${b.id}`) }))}
              onChange={(bodyType) => patchSelected<Character>('character', () => {
                const s = bodyPreset(bodyType).scale
                return { bodyType, scale: { x: s, y: s, z: s }, modelUrl: undefined, modelName: undefined }
              })} />
          </Field>
          <Transform entity={character} kind="character" />
          {!character.modelUrl && <ColorField kind="character" value={character.color} />}
        </div>
      )}
    </>
  )
}

function MotionTabs({ id, children }: { id: string; children: ReactNode }) {
  const tab = useDirector((s) => s.tab)
  const motion = useMotionTab()
  if (!motion) return <>{children}</>
  return (
    <>
      <Tabs
        value={tab === 'motion' ? 'motion' : 'attrs'}
        tabs={[{ id: 'attrs', label: t('d3.tabAttrs') }, { id: 'motion', label: t('d3t.tabMotion') }]}
        onChange={(v) => openTab(id, v)}
      />
      {tab === 'motion' ? <MotionTab targetId={id} /> : children}
    </>
  )
}

function PropPanel({ prop }: { prop: Prop }) {
  const ref: EntityRef = { kind: 'prop', id: prop.id }
  return (
    <div className="d3-props">
      <Field label={t('d3.name')}><TextField value={prop.label} onChange={(label) => patchEntity(ref, { label })} /></Field>
      <Transform entity={prop} kind="prop" />
      {!prop.modelUrl && <ColorField kind="prop" value={prop.color ?? '#d7e7ff'} />}
      {isLight(prop.assetId) && (
        <Field label={t('d3.lightIntensity')}>
          <SliderRow value={prop.intensity ?? 5} min={0} max={20} step={0.5} digits={1} wide onChange={(intensity, transient) => patchSelected<Prop>('prop', () => ({ intensity }), transient)} />
        </Field>
      )}
      {prop.assetId === 'light_spot' && (
        <Field label={t('d3.spotAngle')}>
          <SliderRow value={prop.spotAngle ?? 35} min={5} max={80} suffix="°" wide onChange={(spotAngle, transient) => patchSelected<Prop>('prop', () => ({ spotAngle }), transient)} />
        </Field>
      )}
      {prop.assetId === 'image_board' &&<Field label={t('d3.imageUrl')}><TextField value={prop.imageUrl ?? ''} onChange={(imageUrl) => patchEntity(ref, { imageUrl })} /></Field>}
    </div>
  )
}

function EmptyPanel({ empty }: { empty: EmptyObject }) {
  const ref: EntityRef = { kind: 'emptyObject', id: empty.id }
  return (
    <div className="d3-props">
      <Field label={t('d3.name')}><TextField value={empty.label} onChange={(label) => patchEntity(ref, { label })} /></Field>
      <Vec3Field label={t('d3.position')} value={empty.position} onChange={(position, transient) => patchEntity(ref, { position }, transient)} />
    </div>
  )
}

const TITLES = { character: 'd3.titleCharacter', prop: 'd3.titleProp', camera: 'd3.titleCamera', emptyObject: 'd3.titleEmpty', group: 'd3.titleGroup' }

export function Properties() {
  const composition = useDirector((s) => s.composition)
  useDirector((s) => s.selected)
  const curve = useTimeline((s) => s.open && !!s.curve)
  if (!composition) return null
  if (curve) return <SegmentCurvePanel />
  const refs = selectedRefs()
  const first = refs[refs.length - 1]
  const entity = first && entityOf(composition, first)
  const people = refs.filter((r) => r.kind === 'character').length
  const title = !first || !entity ? t('d3.titleScene')
    : first.kind === 'character' && people > 1 ? t('d3.titleCharacters', people)
    : t(first.kind === 'prop' && isLight((entity as Prop).assetId) ? 'd3.titleLight' : TITLES[first.kind])
  const body = () => {
    if (!first || !entity) return <EnvPanel />
    if (first.kind === 'character') return <CharacterPanel character={entity as Character} multi={people} />
    if (first.kind === 'prop') return <MotionTabs id={first.id}><PropPanel prop={entity as Prop} /></MotionTabs>
    if (first.kind === 'emptyObject') return <EmptyPanel empty={entity as EmptyObject} />
    if (first.kind === 'camera') return <CameraPanel id={first.id} />
    return (
      <MotionTabs id={first.id}>
        <div className="d3-props">
          <Field label={t('d3.name')}><TextField value={(entity as { label: string }).label} onChange={(label) => patchEntity(first, { label })} /></Field>
        </div>
      </MotionTabs>
    )
  }
  return (
    <aside className="d3-right">
      <header className="d3-right-head">{title}</header>
      <div className="d3-right-body">{body()}</div>
    </aside>
  )
}
