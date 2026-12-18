import type { ReactNode } from 'react'

import { t } from '../../../platform/i18n'
import type { ReelNode } from '../../../canvas/store'
import { IconClose, IconRedo, IconTrash, IconUndo } from '../../../ui/icons'
import { Sep } from '../../ui/Bar'
import { IconEraser } from '../../ui/icons'
import { applyMask, redo, reopen, tooSmall, undo, useMask, type Box, type Pen } from './maskEdit'
import { IconBrush, IconList, IconPoint, IconSelectBox, IconStrokeWidth } from './maskIcons'
import { MaskOptions } from './MaskOptions'
import { useTool, type MaskTool } from '../../mode'
import '../../../styles/image-tools.css'

const PEN_ICONS: Record<Pen, ReactNode> = { point: <IconPoint />, box: <IconSelectBox />, brush: <IconBrush />, eraser: <IconEraser /> }

const title = (tool: MaskTool) => t(tool === 'element' ? 'tools.element' : `mask.${tool}`)

function Tool({ icon, label, active, disabled, onClick }: { icon: ReactNode; label: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button className={`cr-tb-icon${active ? ' is-active' : ''}`} title={label} aria-label={label} disabled={disabled} onClick={onClick}>{icon}</button>
}

export function MaskBar({ tool, name = title(tool) }: { tool: MaskTool; name?: string }) {
  const { pen, size, strokes, undone, draft, regions, busy, set } = useMask()
  const close = useTool((s) => s.close)
  const pens: Pen[] = tool === 'element' ? ['point', 'box', 'brush'] : ['brush', 'box', 'eraser']
  const sized = tool !== 'element' || pen === 'brush'
  const undoable = tool === 'element' ? !!draft || regions.length > 0 : strokes.length > 0
  return (
    <>
      <button className="cr-tb-btn" title={t('me.close', name)} disabled={busy} onClick={close}><IconClose size={14} /><span>{name}</span></button>
      <Sep />
      {pens.map((p) => <Tool key={p} icon={PEN_ICONS[p]} label={t(`me.pen.${p}`)} active={pen === p} disabled={busy} onClick={() => set({ pen: p })} />)}
      {sized && (
        <>
          <Sep />
          <label className="cr-me-size" title={t('me.size')}>
            <IconStrokeWidth />
            <input
              className="cr-tb-range"
              type="range"
              min={tool === 'element' ? 1 : 2}
              max={tool === 'element' ? 10 : 80}
              value={size}
              aria-label={t('me.size')}
              onChange={(e) => set({ size: Number(e.target.value) })}
            />
          </label>
        </>
      )}
      <Sep />
      <Tool icon={<IconUndo />} label={t('tb.undo')} disabled={busy || !undoable} onClick={() => undo(tool)} />
      {tool !== 'element' && <Tool icon={<IconRedo />} label={t('tb.redo')} disabled={busy || !undone.length} onClick={() => redo(tool)} />}
    </>
  )
}

export function Thumb({ src, box, w, h }: { src: string; box: Box; w: number; h: number }) {
  return (
    <svg className="cr-me-thumb" viewBox={`${box.x} ${box.y} ${Math.max(1, box.width)} ${Math.max(1, box.height)}`} preserveAspectRatio="xMidYMid meet">
      <image href={src} width={w} height={h} />
    </svg>
  )
}

function Records({ node }: { node: ReelNode }) {
  const { src, w, h, unit, draft, regions, busy, set } = useMask()
  const close = useTool((s) => s.close)
  const blocked = regions.some((r) => tooSmall(r.box, w, h, unit))
  return (
    <div className="cr-me-panel">
      <header>
        <span><IconList />{t('me.content')}</span>
        <small>{regions.length ? t('me.count', regions.length) : t('me.pending')}</small>
      </header>
      {regions.length > 0 && (
        <div className="cr-me-rows">
          {regions.map((r, i) => (
            <div key={i} className="cr-me-row">
              <button disabled={!!draft || busy} onClick={() => reopen(i)}>
                <span className="cr-me-tag"><Thumb src={src} box={r.box} w={w} h={h} />{r.name ?? t('me.selection')}</span>
                {r.move && <span className="cr-me-tag is-move">{t('me.move')}</span>}
                {r.ref && <span className="cr-me-tag is-ref"><img src={r.ref.url} alt="" /><span>{r.ref.name}</span></span>}
                <span className="cr-me-text">{r.prompt}</span>
              </button>
              {!draft && !busy && <button className="cr-me-del" title={t('me.delete')} onClick={() => set({ regions: regions.filter((_, j) => j !== i) })}><IconTrash size={14} /></button>}
            </div>
          ))}
        </div>
      )}
      {regions.length > 0 && (
        <footer>
          <button className="cr-me-ghost" disabled={busy} onClick={close}>{t('me.cancel')}</button>
          <button className="cr-me-go" disabled={busy || !!draft || blocked} onClick={() => void applyMask(node, 'element')}>{busy ? t('me.generating') : t('tools.generate')}</button>
        </footer>
      )}
    </div>
  )
}

function PaintPrompt({ node, tool }: { node: ReelNode; tool: 'inpaint' | 'erase' }) {
  const { strokes, prompt, busy, set } = useMask()
  const ready = strokes.some((s) => !s.erase) && !busy && (tool === 'erase' || !!prompt.trim())
  return (
    <div className={`cr-me-prompt is-${tool}`}>
      {tool === 'inpaint' && <textarea rows={2} placeholder={t('mask.prompt')} value={prompt} onChange={(e) => set({ prompt: e.target.value })} />}
      <footer>
        <MaskOptions tool={tool} />
        <button className="cr-me-go" disabled={!ready} onClick={() => void applyMask(node, tool)}>{busy ? t('me.generating') : t('tools.generate')}</button>
      </footer>
    </div>
  )
}

export function MaskPanel({ node, tool }: { node: ReelNode; tool: MaskTool }) {
  return tool === 'element' ? <Records node={node} /> : <PaintPrompt node={node} tool={tool} />
}
