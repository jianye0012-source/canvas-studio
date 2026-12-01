import { useReactFlow } from '@xyflow/react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'

import { t } from '../../platform/i18n'
import { materialOf, type MaterialKind } from '../../generation/materials'
import { IconEffectLib, IconMaterials, IconStyleLib } from '../../ui/assetIcons'
import { useEscape } from '../../ui/escape'
import { applyMaterial, MaterialLibrary } from '../../generation/ui/MaterialLibrary'
import { IconPreset } from './groupIcons'
import { IconClose, IconHand, IconHelp, IconPointer, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { PresetPanel } from '../../generation/ui/PresetPanel'
import { useReel } from '../store'
import { KuanyanImport } from '../../library/ui/KuanyanImport'
import { ReferenceGallery } from '../../library/ui/ReferenceGallery'
import '../../styles/library.css'

export const useMaterialModal = create<{ kind: MaterialKind | null }>(() => ({ kind: null }))

const setLib = (kind: MaterialKind | null) => useMaterialModal.setState({ kind })

const IconKuanyan = () => stroke(16, <><path d="M4 7l6-3 6 3-6 3-6-3z" /><path d="M4 7v6l6 3 6-3V7" /><path d="M10 10v6" /></>)
const IconRefLib = () => stroke(16, <><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="11" y="3" width="6" height="6" rx="1" /><rect x="3" y="11" width="6" height="6" rx="1" /><rect x="11" y="11" width="6" height="6" rx="1" /></>)

export function RefLibButtons() {
  const rf = useReactFlow()
  const [kuanyan, setKuanyan] = useState(false)
  const [refLib, setRefLib] = useState(false)
  const insertKuanyan = (item: { image: string; name: string }) => {
    const { addNode } = useReel.getState()
    addNode('image', rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 }), { outputs: [item.image], name: item.name })
  }
  return (
    <>
      <button className={`cr-tool${kuanyan ? ' is-active' : ''}`} title={t('kuanyan.title')} onClick={() => setKuanyan(true)}><IconKuanyan /></button>
      <button className={`cr-tool${refLib ? ' is-active' : ''}`} title={t('gallery.title')} onClick={() => setRefLib(true)}><IconRefLib /></button>
      {kuanyan && <KuanyanImport onClose={() => setKuanyan(false)} onInsertCanvas={insertKuanyan} />}
      {refLib && <ReferenceGallery onClose={() => setRefLib(false)} />}
    </>
  )
}

export function MaterialsButton() {
  const rf = useReactFlow()
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const lib = useMaterialModal((s) => s.kind)
  const [presets, setPresets] = useState(false)
  const show = (kind: MaterialKind) => {
    setOpen(false)
    setLib(kind)
  }
  const pick = (id: string) => {
    applyMaterial(materialOf(id)!, rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 }))
    setLib(null)
  }
  return (
    <>
      <button ref={ref} className={`cr-tool${open || lib ? ' is-active' : ''}`} title={t('materials.title')} onClick={() => { setOpen(!open); setPresets(false) }}><IconMaterials /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} align="center" className="cr-tool-pop">
        <div className="cr-menu-title">{t('materials.title')}</div>
        <button className="cr-menu-item" onClick={() => show('style')}><IconStyleLib />{t('toolbar.styleLib')}</button>
        <button className="cr-menu-item" onClick={() => show('effect')}><IconEffectLib />{t('toolbar.effectLib')}</button>
        <button className="cr-menu-item" onClick={() => { setOpen(false); setPresets(true) }}><IconPreset />{t('presets.open')}</button>
      </Popover>
      <PresetPanel anchor={ref.current} open={presets} onClose={() => setPresets(false)} />
      {lib && <MaterialLibrary kind={lib} onPick={pick} onClose={() => setLib(null)} />}
    </>
  )
}

export function ModeButton({ hand, setHand }: { hand: boolean; setHand: (hand: boolean) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const pick = (value: boolean) => { setHand(value); setOpen(false) }
  return (
    <>
      <button
        ref={ref}
        className={`cr-tool${open ? ' is-active' : ''}`}
        title={t(hand ? 'toolbar.modeHand' : 'toolbar.modeMove')}
        onClick={() => setOpen(!open)}
      >
        {hand ? <IconHand /> : <IconPointer />}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} align="center" className="cr-mode-pop">
        <button className={`cr-menu-item${hand ? '' : ' is-active'}`} onClick={() => pick(false)}><IconPointer size={16} /><span>{t('toolbar.modeMove')}</span><kbd>V</kbd></button>
        <button className={`cr-menu-item${hand ? ' is-active' : ''}`} onClick={() => pick(true)}><IconHand size={16} /><span>{t('toolbar.modeHand')}</span><kbd>H</kbd></button>
      </Popover>
    </>
  )
}

const GUIDE = ['canvas', 'generate', 'organize', 'director']

function Tutorial({ onClose }: { onClose: () => void }) {
  useEscape(onClose)
  return createPortal(
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-dialog cr-guide" onClick={(e) => e.stopPropagation()}>
        <header><b>{t('guide.title')}</b><button onClick={onClose}><IconClose size={16} /></button></header>
        <div className="cr-guide-body">
          {GUIDE.map((k) => (
            <section key={k}>
              <h4>{t(`guide.${k}`)}</h4>
              <ul>{t(`guide.${k}.body`).split('\n').map((line) => <li key={line}>{line}</li>)}</ul>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function HelpButton() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [guide, setGuide] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-tool${open ? ' is-active' : ''}`} title={t('toolbar.help')} onClick={() => setOpen(!open)}><IconHelp /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} align="center" className="cr-mode-pop">
        <button className="cr-menu-item" onClick={() => { setOpen(false); setGuide(true) }}><span>{t('guide.title')}</span></button>
      </Popover>
      {guide && <Tutorial onClose={() => setGuide(false)} />}
    </>
  )
}
