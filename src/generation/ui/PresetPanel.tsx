import { useReactFlow } from '@xyflow/react'
import { useEffect } from 'react'

import { t } from '../../platform/i18n'
import { applyTemplate, deleteTemplate, loadTemplates, PRESET_MIME, useTemplates, type Template } from '../templates'
import { ask } from '../../ui/ask'
import { IconClose, IconHelp, IconTrash } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import '../../styles/generation.css'

export function PresetPanel({ anchor, open, onClose }: { anchor: HTMLElement | null; open: boolean; onClose: () => void }) {
  const rf = useReactFlow()
  const { list, loaded } = useTemplates()
  useEffect(() => {
    if (open) loadTemplates().catch(() => toast(t('presets.listFailed'), true))
  }, [open])
  const use = (tpl: Template) => {
    const c = rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
    const { width, height } = tpl.nodes[0].style ?? {}
    applyTemplate(tpl, { x: c.x - Number(width ?? 0) / 2, y: c.y - Number(height ?? 0) / 2 })
    onClose()
  }
  const remove = async (tpl: Template) => {
    if (!(await ask({ title: t('presets.delete'), message: t('presets.deleteConfirm'), confirm: t('presets.deleteOk'), danger: true }))) return
    deleteTemplate(tpl.id).then(() => toast(t('presets.deleted')), () => toast(t('presets.deleteFailed'), true))
  }
  return (
    <Popover anchor={anchor} open={open} onClose={onClose} align="center" className="cr-preset-panel">
      <header>
        <div className="cr-preset-head">
          <b>{t('presets.mine')}</b>
          <span className="cr-preset-help" aria-label={t('presets.help')}><IconHelp /><span className="cr-preset-intro">{t('presets.intro')}</span></span>
        </div>
        <button onClick={onClose}><IconClose size={14} /></button>
      </header>
      <div className="cr-preset-body">
        {!loaded ? <div className="cr-preset-empty">{t('presets.loading')}</div>
          : !list.length ? <div className="cr-preset-empty">{t('presets.empty')}</div>
            : (
              <div className="cr-preset-grid">
                {list.map((tpl) => (
                  <div key={tpl.id} className="cr-preset-card" draggable onDragStart={(e) => e.dataTransfer.setData(PRESET_MIME, tpl.id)}>
                    <span className="cr-preset-thumb">
                      {tpl.cover && <img src={tpl.cover} alt="" draggable={false} />}
                      <span className="cr-preset-hover">
                        <button className="cr-preset-trash" title={t('presets.delete')} onClick={() => void remove(tpl)}><IconTrash size={12} /></button>
                        <button className="cr-preset-use" onClick={() => use(tpl)}>{t('presets.use')}</button>
                      </span>
                    </span>
                    <span className="cr-preset-name" title={tpl.name}>{tpl.name}</span>
                  </div>
                ))}
              </div>
            )}
      </div>
    </Popover>
  )
}
