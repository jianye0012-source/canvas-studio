import { NodeToolbar, Position } from '@xyflow/react'
import { useRef, useState, type RefObject } from 'react'

import { canGenerate, missingInput, notInstalled, writes } from '../generate'
import { t } from '../../platform/i18n'
import { run, useCancelling } from '../jobs'
import { allMaterials, markUsed, materialName, materialOf, useMaterials } from '../materials'
import { isSpeech, useModelsChecked } from '../models'
import { stopJob } from '../../nodes/JobStatus'
import { readsPrompt } from '../../tools/ops'
import { isEdit, isKind, useReel, type NodeOf, type ReelNode } from '../../canvas/store'
import { AiEdit } from '../../timeline/AiEdit'
import { DirectionRow } from '../../direction/ui/DirectionRow'
import { AttachmentChips } from './Attachments'
import { AdvancedSettings, IconSliders } from './AutoLink'
import { CameraChip } from './CameraPresets'
import { VideoPlanChip } from './Keyframes'
import { CharacterChip } from './LibraryChips'
import { MarkChip } from './Mark'
import { ModelPicker } from './ModelPicker'
import { ModePicker } from './ModePicker'
import { OpCard } from './OpCard'
import { presetLabel, presetOf, PresetPicker } from './PresetPicker'
import { PromptBox } from './PromptBox'
import { DirectorStyleButton } from './DirectorStyle'
import { OptimizeButton } from './Optimize'
import { FillerChip, PauseChip, TranslateButton } from './PromptTools'
import { PromptLibraryButton } from './PromptLibrary'
import { PickBanner, RefPicker, RefThumbs } from './RefPicker'
import { usePick } from './pick'
import { ExpandedPanel, useExpanded } from './ExpandedPanel'
import { SettingsPicker } from './SettingsPicker'
import { TextModelPicker } from './TextModelPicker'
import { VoiceButton } from '../../audio/ui/VoiceDialog'
import { accepted } from '../refs'
import { ModelWarning, RefNotice, StyleWarning, UnusedRefs } from './Warnings'
import { IconArrowUp, IconClose, IconSpark, IconStop } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { attempt, toast } from '../../ui/Toast'
import { ScriptPresetChip } from '../../script/ui/ScriptPresetChip'
import { confirmRegenerate } from '../../script/ui/confirm'
import '../../styles/generation.css'

function EffectPicker({ node }: { node: NodeOf<'video'> }) {
  const patch = useReel((s) => s.patch)
  useMaterials((s) => s.custom)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const current = materialOf(node.data.settings.effect)
  const set = (id?: string) => {
    patch(node.id, { settings: { ...node.data.settings, effect: id } })
    if (id) markUsed(id)
    setOpen(false)
  }
  const blocked = !!node.data.settings.cameras?.length
  return (
    <>
      <button
        ref={ref}
        className={`cr-chip${current ? ' cr-chip-op' : ''}${blocked ? ' is-blocked' : ''}`}
        title={blocked ? t('pchip.cameraBlocksEffect') : undefined}
        onClick={() => (blocked ? toast(t('pchip.cameraSet')) : setOpen(!open))}
      >
        <IconSpark size={14} />{current ? materialName(current) : t('materials.effect')}
        {current && <span className="cr-chip-x" onClick={(e) => { e.stopPropagation(); set(undefined) }}><IconClose size={10} /></span>}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-styles cr-effects">
        {allMaterials().filter((m) => m.kind === 'effect').map((m) => (
          <button key={m.id} className={m.id === current?.id ? 'is-active' : ''} title={m.prompt} onClick={() => set(m.id)}>
            {m.preview && <img src={m.preview} alt="" loading="lazy" decoding="async" />}
            <span>{materialName(m)}</span>
          </button>
        ))}
      </Popover>
    </>
  )
}

function needText(node: ReelNode): string {
  const need = missingInput(node)
  if (!need) return ''
  return node.type === 'video' && !node.data.op && node.data.settings.mode === 'text' && need === 'promptOrMedia' ? t('parity.need.textMode') : t(`parity.need.${need}`)
}

function Chips({ node, area }: { node: ReelNode; area: RefObject<HTMLDivElement | null> }) {
  const { op } = node.data
  const preset = presetOf(op)
  const speech = node.type === 'audio' && isSpeech(node.data.model)
  return (
    <div className="cr-gen-refs">
      {op && !isEdit(node) && (
        <span className="cr-chip cr-chip-op">
          {preset ? t('gen.presetWith', presetLabel(preset)) : node.data.name}
          {readsPrompt(op) && <button onClick={() => useReel.getState().patch(node.id, { op: undefined })}><IconClose size={10} /></button>}
        </span>
      )}
      {speech ? <><PauseChip node={node} area={area} /><FillerChip node={node} area={area} /></> : accepted(node).length > 0 && <RefPicker node={node} />}
      {(node.type === 'image' || node.type === 'video') && !op && <MarkChip node={node} area={area} />}
      {node.type === 'script' && <ScriptPresetChip value={node.data.settings.preset} onChange={(preset) => useReel.getState().patch(node.id, { settings: { ...node.data.settings, preset } })} />}
      {isKind(node, 'video') && !op && <EffectPicker node={node} />}
      {node.type === 'video' && !op && accepted(node).includes('image') && <CharacterChip node={node} />}
      {node.type === 'video' && !op && <CameraChip node={node} area={area} />}
      {node.type === 'video' && !op && <VideoPlanChip node={node} />}
      {node.type === 'video' && !op && <AttachmentChips node={node} />}
      <ModelWarning node={node} />
      <UnusedRefs node={node} />
      <StyleWarning node={node} />
    </div>
  )
}

const idleTitle = (node: ReelNode) => (notInstalled(node).length ? t('models.notInstalled', notInstalled(node)[0]) : needText(node) || t('gen.generate'))

export function GenPanel({ node }: { node: ReelNode }) {
  useReel((s) => s.edges)
  const area = useRef<HTMLDivElement>(null)
  const [advanced, setAdvanced] = useState(false)
  const running = !!node.data.job
  const cancelling = useCancelling((st) => !!st[node.id])
  const checked = useModelsChecked()
  const picking = usePick((s) => s.target === node.id)
  const ready = canGenerate(node) && checked && !picking
  const submit = () => (running ? attempt(stopJob(node)) : ready && !cancelling && void confirmRegenerate(node).then((ok) => ok && run(node.id)))
  const { op } = node.data
  const speech = node.type === 'audio' && isSpeech(node.data.model)
  const media = node.type === 'image' || node.type === 'video' || node.type === 'audio'
  const fixed = !!op && !isEdit(node) && !readsPrompt(op)
  const expanded = useExpanded((s) => s.node === node.id)
  const body = (
    <>
      {(node.type === 'image' || node.type === 'video') && !op && <DirectionRow node={node} />}
      <Chips node={node} area={area} />
      <RefThumbs node={node} area={isEdit(node) || fixed ? undefined : area} />
      {isEdit(node) ? <AiEdit node={node} /> : fixed ? <OpCard node={node} /> : <PromptBox node={node} area={area} onSubmit={submit} />}
      {!isEdit(node) && <div className="cr-gen-bar">
        {/* pickers on the left shorten with an ellipsis; when even that does not fit they take a row of their own above the icons and Generate */}
        <div className="cr-gen-pickers">
        {!op && (writes(node) ? <TextModelPicker node={node} /> : <ModelPicker node={node} />)}
        {!op && node.type === 'video' && <ModePicker node={node} />}
        {!op && media && (
          <>
            <span className="cr-gen-sep" />
            {speech && <VoiceButton node={node} />}
            <SettingsPicker node={node} />
          </>
        )}
        {node.type === 'image' && op?.type === 'scene' && <SettingsPicker node={node} />}
        </div>
        <div className="cr-gen-actions">
        {node.type === 'image' && (!op || presetOf(op)) && <PresetPicker node={node} />}
        {!fixed && <PromptLibraryButton node={node} area={area} />}
        {!fixed && <TranslateButton node={node} />}
        {node.type === 'video' && !op && <DirectorStyleButton node={node} />}
        {!op && node.type === 'video' && <OptimizeButton node={node} />}
        {(node.type === 'image' || node.type === 'video') && !op && (
          <button className={`cr-gen-icon${advanced ? ' is-on' : ''}`} title={t('autolink.advanced')} onClick={() => setAdvanced(!advanced)}><IconSliders /></button>
        )}
        <button
          className={`cr-gen-go${running ? ' is-running' : ''}`}
          disabled={!running && (!ready || cancelling)}
          onClick={submit}
          title={running ? t('gen.stop') : cancelling ? t('job.cancelling') : !checked ? t('models.checking') : picking ? t('ref.pickBlocksSend') : idleTitle(node)}
        >
          {running ? <IconStop /> : checked ? <IconArrowUp /> : <span className="cr-spinner cr-spinner-xs" />}
        </button>
        </div>
      </div>}
      {advanced && (node.type === 'image' || node.type === 'video') && !op && <AdvancedSettings node={node} />}
      <PickBanner node={node} />
      <RefNotice />
    </>
  )
  if (expanded) return <ExpandedPanel node={node}>{body}</ExpandedPanel>
  return (
    <NodeToolbar nodeId={node.id} position={Position.Bottom} offset={20} isVisible className="cr-gen nodrag nopan nowheel">
      {body}
    </NodeToolbar>
  )
}
