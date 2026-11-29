import { memo, useCallback, useMemo, useRef, useState, type CSSProperties } from 'react'

import { plotRefs } from '../entityRefs'
import { t } from '../../platform/i18n'
import { blankShot, CAMERA_TIPS, isChinese, localized, shotKey, SHOT_SIZES, type Script, type Shot } from '../script'
import type { NodeOf } from '../../canvas/store'
import { IconDrag, IconPlus } from '../../ui/icons'
import { AssetsCell, DurationCell, PromptCell, ROW_COLORS, RowMenu, SizeCell, TextCell } from './Cells'
import { ComposeDialog } from './ComposeDialog'
import { DialogueCell, PlotCell } from './RefCells'
import { editShot, setShots } from '../stages'
import { filterShots, gridOf, TableBar, visibleColumns } from './TableView'

const TEXT_FIELDS: Partial<Record<string, 'lighting' | 'emotion' | 'audio' | 'camera'>> = { lighting: 'lighting', emotion: 'emotion', audio: 'audio', camera: 'camera' }

interface RowProps {
  nodeId: string
  shot: Shot
  cast: Script
  columns: string[]
  sizes: string[]
  tips: string[]
  armed: boolean
  over: boolean
  dragging: boolean
  onArm: (key: string | null) => void
  onOver: (key: string | null) => void
  onDrop: (key: string) => void
  onDelete: (key: string) => void
}

const Row = memo(function Row({ nodeId, shot: s, cast, columns, sizes, tips, armed, over, dragging, onArm, onOver, onDrop, onDelete }: RowProps) {
  const key = shotKey(s)
  const edit = (part: Partial<Shot>) => editShot(nodeId, key, part)
  return (
    <div
      className={`cr-sc-row${over && !armed ? ' is-over' : ''}${armed ? ' is-dragging' : ''}`}
      style={s.color ? { boxShadow: `inset 3px 0 0 ${ROW_COLORS[s.color]}`, background: `${ROW_COLORS[s.color]}14` } : undefined}
      draggable={armed}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', key) }}
      onDragOver={(e) => { if (!dragging) return; e.preventDefault(); onOver(key) }}
      onDrop={(e) => { e.preventDefault(); onDrop(key) }}
      onDragEnd={() => { onArm(null); onOver(null) }}
    >
      {columns.map((c) => {
        if (c === 'number') return (
          <span key={c} className="cr-sc-num">
            <i className="cr-sc-grip" title={t('shots.dragRow')} onPointerDown={() => onArm(key)} onPointerUp={() => onArm(null)}><IconDrag /></i>
            {s.number}
          </span>
        )
        if (c === 'plot') return <PlotCell key={c} script={cast} scriptId={nodeId} shot={s} refs={plotRefs(cast, s)} onSave={edit} />
        if (c === 'dialogue') return <DialogueCell key={c} script={cast} scriptId={nodeId} shot={s} onSave={edit} />
        if (c === 'duration') return <DurationCell key={c} value={s.duration} onSave={(duration) => edit({ duration })} />
        const field = TEXT_FIELDS[c]
        if (field) return <TextCell key={c} label={t(`shots.col.${c}`)} value={s[field]} tips={c === 'camera' ? tips : undefined} onSave={(v) => edit({ [field]: v })} />
        if (c === 'assets') return <AssetsCell key={c} script={cast} shot={s} onSave={edit} />
        if (c === 'size') return <SizeCell key={c} value={s.shotSize} options={sizes} onSave={(shotSize) => edit({ shotSize })} />
        if (c === 'prompt') return <PromptCell key={c} nodeId={nodeId} script={cast} shot={s} onSave={edit} />
        return <RowMenu key={c} shot={s} onColor={(color) => edit({ color })} onDelete={() => onDelete(key)} />
      })}
    </div>
  )
})

export function ShotTable({ node, stage, onNext }: { node: NodeOf<'script'>; stage: number; onNext: () => void }) {
  const script = node.data.script!
  const [armed, setArmed] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [compose, setCompose] = useState(false)
  const zh = isChinese(script)
  const sizes = useMemo(() => localized(SHOT_SIZES, script), [zh])
  const tips = useMemo(() => localized(CAMERA_TIPS, script), [zh])
  const cast = useMemo(() => ({ ...script, shots: [] }), [script.characters, script.scenes, script.props])
  const columns = useMemo(() => visibleColumns(script), [script.table?.hidden])
  const shots = script.shots
  const rows = useMemo(() => filterShots(script), [script.shots, script.table?.filters, cast])

  const latest = useRef({ armed, shots })
  latest.current = { armed, shots }

  const drop = useCallback((to: string) => {
    const { armed: from, shots: list } = latest.current
    if (from && from !== to) {
      const next = [...list]
      const target = next.findIndex((s) => shotKey(s) === to)
      const [shot] = next.splice(next.findIndex((s) => shotKey(s) === from), 1)
      next.splice(target, 0, shot)
      setShots(node.id, next)
    }
    setArmed(null)
    setOver(null)
  }, [node.id])
  const remove = useCallback((key: string) => setShots(node.id, latest.current.shots.filter((x) => shotKey(x) !== key)), [node.id])

  return (
    <div className="cr-sc-panel">
      <TableBar nodeId={node.id} script={script} />
      <div className="cr-sc-table" style={{ '--sc-cols': gridOf(columns) } as CSSProperties}>
        <div className="cr-sc-row cr-sc-headrow">
          {columns.map((c) => <span key={c} className={`is-${c}${c === 'prompt' && stage === 2 ? ' is-focus' : ''}`} title={t(`shots.tip.${c}`)}>{t(`shots.col.${c}`)}</span>)}
        </div>
        {rows.map((s) => {
          const key = shotKey(s)
          return (
            <Row
              key={key}
              nodeId={node.id}
              shot={s}
              cast={cast}
              columns={columns}
              sizes={sizes}
              tips={tips}
              armed={armed === key}
              over={over === key}
              dragging={!!armed}
              onArm={setArmed}
              onOver={setOver}
              onDrop={drop}
              onDelete={remove}
            />
          )
        })}
      </div>
      <footer className="cr-sc-foot">
        <button className="cr-sc-add" onClick={() => setShots(node.id, [...shots, blankShot(shots.length + 1)])}><IconPlus size={16} />{t('shots.addShot')}</button>
        <span className="cr-gen-fill" />
        {stage === 0 && <button className="cr-sc-cta" onClick={onNext}>{t('shots.next.assets')}</button>}
        {stage === 2 && <button className="cr-sc-cta" disabled={!shots.length} onClick={() => setCompose(true)}>{t('shots.composeAll')}</button>}
      </footer>
      {compose && <ComposeDialog node={node} onClose={() => setCompose(false)} />}
    </div>
  )
}
