import { useReactFlow, useStore } from '@xyflow/react'
import { useRef, useState } from 'react'

import { useBot } from '../../agent/bot'
import { revertTidy, tidy, useTidy } from '../commands'
import { t } from '../../platform/i18n'
import { MIN_ZOOM } from '../layout'
import { IconCharacter } from '../../ui/assetIcons'
import { IconAgent, IconClose, IconHistory, IconKeyboard, IconLinks, IconMagnet, IconMap, IconPanel, IconPlus, IconTidy } from '../../ui/icons'
import { OutlierNotice } from './OutlierNotice'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { HelpButton, MaterialsButton, ModeButton, RefLibButtons } from './ToolbarMenus'
import { Tooltips } from '../../ui/Tooltips'
import { useUi } from './uiState'

interface Props {
  hand: boolean
  setHand: (hand: boolean) => void
  onAdd: (x: number, y: number) => void
  onCloseMenu: () => void
  menuOpen: boolean
}

export function Toolbar({ hand, setHand, onAdd, onCloseMenu, menuOpen }: Props) {
  const ref = useRef<HTMLButtonElement>(null)
  const panel = useUi((s) => s.panel)
  const setPanel = useUi((s) => s.setPanel)
  const shortcuts = useUi((s) => s.shortcuts)
  const setShortcuts = useUi((s) => s.setShortcuts)
  const agentOpen = useBot((s) => s.open)
  const add = () => {
    if (menuOpen) return onCloseMenu()
    const r = ref.current!.getBoundingClientRect()
    onAdd(r.left + r.width / 2, r.top)
  }
  return (
    <div className="cr-toolbar">
      <button ref={ref} className="cr-tool cr-tool-add" data-menu-toggle title={t('toolbar.add')} onClick={add}>
        {menuOpen ? <IconClose /> : <IconPlus />}
      </button>
      <ModeButton hand={hand} setHand={setHand} />
      <MaterialsButton />
      <RefLibButtons />
      <button className={`cr-tool${panel === 'library' ? ' is-active' : ''}`} title={t('studio.title')} onClick={() => setPanel('library')}><IconCharacter /></button>
      <button className={`cr-tool${panel === 'history' ? ' is-active' : ''}`} title={t('toolbar.history')} onClick={() => setPanel('history')}><IconHistory /></button>
      <span className="cr-tool-sep" />
      <button className={`cr-tool${shortcuts ? ' is-active' : ''}`} data-shortcuts-toggle title={t('toolbar.shortcuts')} onClick={() => setShortcuts(!shortcuts)}><IconKeyboard /></button>
      <HelpButton />
      {!agentOpen && (
        <button className="cr-director" aria-label={t('director.name')} onClick={() => useBot.setState({ open: true })}>
          <span className="cr-agent-orb"><IconAgent /></span>{t('director.name')}
        </button>
      )}
      <Tooltips />
    </div>
  )
}

export function CanvasControls() {
  const zoom = useStore((s) => Math.round(s.transform[2] * 100)) / 100
  const rf = useReactFlow()
  const ui = useUi()
  const ref = useRef<HTMLButtonElement>(null)
  const tidyRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const tidied = useTidy((s) => !!s.before)
  const act = (fn: () => unknown) => { void fn(); setOpen(false) }
  const tidyUp = () => {
    if (!tidy()) return toast(t('arrange.noChange'))
    setTimeout(() => rf.fitView({ duration: 300, padding: 0.15 }), 50)
  }
  return (
    <div className={`cr-zoom${ui.panel === 'assets' ? ' is-docked' : ''}`}>
      {ui.panel !== 'assets' && <button className="cr-ctl-wide" onClick={() => ui.setPanel('assets')}><IconPanel />{t('controls.assets')}</button>}
      <button ref={tidyRef} className="cr-ctl" title={`${t('controls.tidy')} (Alt+Shift+F)`} onClick={tidyUp}><IconTidy /></button>
      <Popover anchor={tidyRef.current} open={tidied} onClose={() => useTidy.setState({ before: null })} className="cr-tidy-ask">
        <p>{t('arrange.keepAsk')}</p>
        <div>
          <button onClick={revertTidy}>{t('arrange.revert')}</button>
          <button className="is-primary" onClick={() => useTidy.setState({ before: null })}>{t('arrange.keep')}</button>
        </div>
      </Popover>
      <OutlierNotice minZoom={MIN_ZOOM} />
      <button className={`cr-ctl${ui.minimap ? ' is-active' : ''}`} title={t('controls.minimap')} onClick={() => ui.toggle('minimap')}><IconMap /></button>
      <button className={`cr-ctl${ui.hideEdges ? ' is-active' : ''}`} title={t('controls.hideEdges')} onClick={() => ui.toggle('hideEdges')}><IconLinks /></button>
      <button className={`cr-ctl${ui.snap ? ' is-active' : ''}`} title={t('controls.snap')} onClick={() => ui.toggle('snap')}><IconMagnet /></button>
      <button ref={ref} className="cr-zoom-btn" onClick={() => setOpen(!open)}>{Math.round(zoom * 100)}%</button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-zoom-menu">
        <input
          className="cr-zoom-input"
          key={Math.round(zoom * 100)}
          defaultValue={`${Math.round(zoom * 100)}%`}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            const v = parseFloat(e.currentTarget.value)
            if (Number.isFinite(v)) act(() => rf.zoomTo(Math.max(MIN_ZOOM,Math.min(8, v / 100)), { duration: 200 }))
          }}
        />
        <button onClick={() => act(() => rf.zoomIn({ duration: 200 }))}>{t('zoom.in')}<kbd>Ctrl +</kbd></button>
        <button onClick={() => act(() => rf.zoomOut({ duration: 200 }))}>{t('zoom.out')}<kbd>Ctrl -</kbd></button>
        <button onClick={() => act(() => rf.zoomTo(0.5, { duration: 200 }))}>{t('zoom.to', 50)}</button>
        <button onClick={() => act(() => rf.zoomTo(1, { duration: 200 }))}>{t('zoom.actual')}<kbd>Ctrl 1</kbd></button>
        <button onClick={() => act(() => rf.zoomTo(2, { duration: 200 }))}>{t('zoom.to', 200)}</button>
        <button onClick={() => act(() => rf.zoomTo(8, { duration: 200 }))}>{t('zoom.to', 800)}</button>
        <button onClick={() => act(() => rf.fitView({ duration: 300, padding: 0.15 }))}>{t('zoom.fit')}<kbd>Ctrl 0</kbd></button>
      </Popover>
    </div>
  )
}
