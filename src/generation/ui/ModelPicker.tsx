import { useEffect, useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { loadModels, modelOf, MODELS, useModelCheck, useModelsChecked, type ModelDef } from '../models'
import { audioKind, normalizeModel } from '../modelRef'
import { switchModel } from '../modelSwitch'
import { modelBlock } from '../refs'
import { useReel, type ReelNode } from '../../canvas/store'
import { IconChevron, IconSpark } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { openChannels } from '../../settings/open'

/** The default entries a node can keep, meaning "whatever is set as the default model for this". */
const DEFAULTS: Record<string, string[]> = { image: ['@image'], video: ['@video'], audio: ['@speech', '@music', '@sfx'] }

const CAP: Record<string, string> = { '@speech': 'speech', '@music': 'music', '@sfx': 'sfx' }

/** Models a node of this kind can run, grouped by channel. Audio nodes list models of the function their model field names. */
function choices(node: ReelNode): ModelDef[] {
  if (node.type !== 'audio') return MODELS.filter((m) => m.kind === node.type)
  const kind = audioKind(node.data.model, modelOf(node.data.model)?.caps)
  return MODELS.filter((m) => m.kind === 'audio' && (m.caps.includes(kind) || (kind === 'sfx' && m.caps.includes('music'))))
}

const eta = (s: number) => (s >= 60 ? `${Math.round(s / 60)}min` : `${s}s`)

interface MenuProps {
  list: ModelDef[]
  value: string
  missing: (id: string) => string[]
  blocked?: (id: string) => string | null
  onPick: (id: string) => void
}

/** A list of models to pick from, for the node panel and for the tools that choose one for something else. */
export function ModelMenu({ list, value, missing: missingOf, blocked: blockedOf = () => null, onPick }: MenuProps) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const checked = useModelsChecked()
  const model = modelOf(value)
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}`} title={model?.label ?? t('gen.noModel')} onClick={() => setOpen(!open)}>
        <IconSpark /><span className="cr-gen-pick-text">{model?.label ?? t('gen.noModel')}</span><IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-model-menu">
        {list.map((m) => {
          const missing = missingOf(m.id)
          const blocked = blockedOf(m.id)
          return (
            <button
              key={m.id}
              className={`cr-model-item${m.id === value ? ' is-active' : ''}`}
              disabled={!!missing.length || !!blocked}
              title={blocked ?? missing.join('\n')}
              onClick={() => {
                onPick(m.id)
                setOpen(false)
              }}
            >
              <span className="cr-model-icon"><IconSpark /></span>
              <span className="cr-model-text">
                <b>{m.label}</b><small>{m.desc}</small>
                {!checked && <small className="cr-model-missing">{t('models.checking')}</small>}
                {missing.length > 0 && <small className="cr-model-missing">{t('models.notInstalled', missing[0])}</small>}
                {blocked && !missing.length && <small className="cr-model-missing">{blocked}</small>}
              </span>
              {m.eta > 0 && <span className="cr-model-eta">{eta(m.eta)}</span>}
            </button>
          )
        })}
      </Popover>
    </>
  )
}

export function ModelPicker({ node }: { node: ReelNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const checked = useModelsChecked()
  useModelCheck((c) => c.at)
  // the refs a node can take decide which models it may switch to
  useReel((s) => s.edges)
  useEffect(() => { if (open) void loadModels() }, [open])
  const current = normalizeModel(node.data.model, (DEFAULTS[node.type]?.[0] ?? '@image') as '@image')
  const model = modelOf(current)
  const isDefault = current.startsWith('@')
  const label = model ? `${isDefault ? `${t('models.default')} · ` : ''}${model.label}` : isDefault ? t(`models.defaultOf.${current.slice(1)}`) : t('gen.noModel')
  const list = choices(node)
  const groups = [...new Set(list.map((m) => m.channelName))]
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}`} title={label} onClick={() => setOpen(!open)}>
        <IconSpark /><span className="cr-gen-pick-text">{label}</span><IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-model-menu">
        {(DEFAULTS[node.type] ?? []).map((id) => {
          const resolved = modelOf(id)
          return (
            <button key={id} className={`cr-model-item${id === current ? ' is-active' : ''}`} onClick={() => { switchModel(node, id); setOpen(false) }}>
              <span className="cr-model-icon"><IconSpark /></span>
              <span className="cr-model-text">
                <b>{t(`models.defaultOf.${id.slice(1)}`)}</b>
                <small>{resolved ? `${resolved.channelName} · ${resolved.label}` : t('models.noneYet')}</small>
              </span>
            </button>
          )
        })}
        {!checked && <div className="cr-model-note">{t('models.checking')}</div>}
        {groups.map((g) => (
          <div key={g} className="cr-model-group">
            <div className="cr-model-group-title">{g}</div>
            {list.filter((m) => m.channelName === g).map((m) => {
              const blocked = modelBlock(node, m.id)
              return (
                <button key={m.id} className={`cr-model-item${m.id === current ? ' is-active' : ''}`} disabled={!!blocked} title={blocked ?? ''} onClick={() => { switchModel(node, m.id); setOpen(false) }}>
                  <span className="cr-model-icon"><IconSpark /></span>
                  <span className="cr-model-text">
                    <b>{m.label}</b><small>{m.caps.filter((c) => c !== 'text').map((c) => t(`models.cap.${c}`)).join(' · ')}</small>
                    {blocked && <small className="cr-model-missing">{blocked}</small>}
                  </span>
                  {m.eta > 0 && <span className="cr-model-eta">{eta(m.eta)}</span>}
                </button>
              )
            })}
          </div>
        ))}
        {checked && !list.length && <div className="cr-model-note">{t('models.noChannel')}</div>}
        <button className="cr-model-item cr-model-manage" onClick={() => { setOpen(false); openChannels() }}>
          <span className="cr-model-text"><b>{t('models.manage')}</b></span>
        </button>
      </Popover>
    </>
  )
}

void CAP
