import type { ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { patchEntity, patchSelected } from '../edit'
import { entityOf, type BodyType, type Character, type EmptyObject, type EntityRef, type Prop, type Vec3 } from '../model'
import { isLight } from '../lighting'
import { MotionTab } from '../MotionTab'
import { BODIES, bodyPreset } from '../presets'
import { selectedRefs, useDirector } from '../store'
import { CameraPanel } from './CameraPanel'
import { EnvPanel } from './EnvPanel'
import { Field, Select, SliderRow, Tabs, TextField, Vec3Field } from './fields'
import { PoseTab } from './PoseTab'

function Transform<T extends Character | Prop>({ entity, kind }: { entity: T; kind: 'character' | 'prop' }) {
  const set = (key: 'position' | 'rotation' | 'scale') => (v: Vec3, transient: boolean) => {
    const d = { x: v.x - entity[key].x, y: v.y - entity[key].y, z: v.z - entity[key].z }
    patchSelected<T>(kind, (e) => ({ [key]: key === 'scale' ? v : { x: e[key].x + d.x, y: e[key].y + d.y, z: e[key].z + d.z } }) as Partial<T>, transient)
  }
  return (
    <>
      <Vec3Field label={t('d3.position')} value={entity.position} onChange={set('position')} />
      <Vec3Field label={t('d3.rotation')} value={entity.rotation} onChange={set('rotation')} step={1} />
      <Vec3Field label={t('d3.scale')} value={entity.scale} onChange={set('scale')} step={0.01} />
      <Field label={t('d3.uniformScale')}>
        <SliderRow value={entity.uniformScale} min={0.1} max={5} step={0.1} digits={1} wide onChange={(v, transient) => patchSelected<T>(kind, () => ({ uniformScale: v }) as Partial<T>, transient)} />
      </Field>
    </>
  )
}

function CharacterPanel({ character, multi }: { character: Character; multi: boolean }) {
  const tab = useDirector((s) => s.tab)
  const ref: EntityRef = { kind: 'character', id: character.id }
  const tabs = [{ id: 'attrs', label: t('d3.tabAttrs') }, { id: 'pose', label: t('d3.tabPose') }, { id: 'motion', label: t('d3t.tabMotion') }]
  return (
    <>
      <Tabs value={tab === 'pose' || tab === 'motion' ? tab : 'attrs'} tabs={tabs} onChange={(v) => useDirector.setState({ tab: v })} />
      {tab === 'motion' ? <MotionTab targetId={character.id} /> : tab === 'pose' ? <PoseTab character={character} /> : (
        <div className="d3-props">
          {multi && <div className="d3-hint">{t('d3.multiCharacters')}</div>}
          {!multi && <Field label={t('d3.name')}><TextField value={character.label} onChange={(label) => patchEntity(ref, { label })} /></Field>}
          <Field label={t('d3.bodyType')}>
            <Select<BodyType> value={character.bodyType} options={BODIES.map((b) => ({ value: b.id, label: t(`d3.body.${b.id}`) }))}
              onChange={(bodyType) => patchSelected<Character>('character', () => {
                const s = bodyPreset(bodyType).scale
                return { bodyType, scale: { x: s, y: s, z: s }, modelUrl: undefined, modelName: undefined }
              })} />
          </Field>
          <Transform entity={character} kind="character" />
        </div>
      )}
    </>
  )
}

function MotionTabs({ id, children }: { id: string; children: ReactNode }) {
  const tab = useDirector((s) => s.tab)
  return (
    <>
      <Tabs
        value={tab === 'motion' ? 'motion' : 'attrs'}
        tabs={[{ id: 'attrs', label: t('d3.tabAttrs') }, { id: 'motion', label: t('d3t.tabMotion') }]}
        onChange={(v) => useDirector.setState({ tab: v })}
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
      <Field label={t('d3.color')}>
        <div className="d3-color">
          <input
            type="color"
            value={prop.color ?? '#d7e7ff'}
            onChange={(e) => patchSelected<Prop>('prop', () => ({ color: e.target.value }), true)}
            onBlur={(e) => patchSelected<Prop>('prop', () => ({ color: e.target.value }))}
          />
          <TextField value={prop.color ?? '#d7e7ff'} onChange={(v) => /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v) && patchEntity(ref, { color: v.startsWith('#') ? v : `#${v}` })} />
        </div>
      </Field>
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
  if (!composition) return null
  const refs = selectedRefs()
  const first = refs[0]
  const entity = first && entityOf(composition, first)
  const body = () => {
    if (!first || !entity) return <EnvPanel />
    if (first.kind === 'character') return <CharacterPanel character={entity as Character} multi={refs.filter((r) => r.kind === 'character').length > 1} />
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
      <header className="d3-right-head">{first && entity ? t(first.kind === 'prop' && isLight((entity as Prop).assetId) ? 'd3.titleLight' : TITLES[first.kind]) : t('d3.titleScene')}</header>
      <div className="d3-right-body">{body()}</div>
    </aside>
  )
}
