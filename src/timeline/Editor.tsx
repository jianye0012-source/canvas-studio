import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { uuid } from '../platform/id'
import { currentOutput, nodeById, useReel } from '../canvas/store'
import { sfxMissing } from '../generation/models'
import {
  IconChevronRight,
  IconClose,
  IconExpand,
  IconMagnet,
  IconMinus,
  IconPause,
  IconPlay,
  IconPlus,
  IconRedo,
  IconSplit,
  IconTransition,
  IconTrash,
  IconTrimLeft,
  IconTrimRight,
  IconUndo,
} from '../ui/icons'
import { useEdit } from './editStore'
import { IconCollapse, IconFullscreen } from './icons'
import { ExportMenu } from './ExportMenu'
import {
  canCut,
  canSplit,
  clock,
  compact,
  cutAt,
  detachAudio,
  endOf,
  mainClips,
  mainTrack,
  MAX_VIDEO_CLIPS,
  removeClips,
  setTransition,
  split,
  syncSources,
  topVideoAt,
  videoEnd,
  type Clip,
  type Timeline,
} from './model'
import { ClipPanel, TransitionLibrary, TransitionPanel } from './Panels'
import { TextPanel } from './TextPanel'
import { Preview } from './Preview'
import { SfxDialog } from './SfxDialog'
import { connectedSources, sourceUrl, waveform } from './sources'
import { TrackAdd } from './TrackAdd'
import { BUTTON_ZOOM_STEP, MAX_SCALE, MIN_SCALE, Tracks } from './Tracks'
import { MAX_VOCAL_SOURCE, separateVocals } from './vocals'
import '../styles/timeline.css'

const MIN_DOCK = 200

const typing = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable
}

function targetClip(tl: Timeline, selected: string[], time: number): Clip | undefined {
  const sel = tl.clips.find((c) => c.id === selected[0])
  if (sel && sel.startTime < time && time < endOf(sel)) return sel
  return topVideoAt(tl, time)
}

function forgetUnused(before: Timeline, after: Timeline): Timeline {
  const gone = before.clips.map((c) => c.sourceNodeId).filter((id) => !after.clips.some((c) => c.sourceNodeId === id))
  if (!gone.length) return after
  return { ...after, videoSourceNodeIds: after.videoSourceNodeIds.filter((id) => !gone.includes(id)), audioSourceNodeIds: after.audioSourceNodeIds.filter((id) => !gone.includes(id)) }
}

const END_SLACK = 0.05

export function Editor() {
  const state = useEdit()
  const { nodeId, tl, time, playing, selected, selectedText, selectedCut, panel, snap, expanded } = state
  const { commit, undo, redo, seek, setPlaying, select, selectText, setPanel, toggleSnap, toggleExpanded, close, notify } = state
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; clip: Clip } | null>(null)
  const [exporting, setExporting] = useState(false)
  const clipboard = useRef<Clip | null>(null)
  const [silent, setSilent] = useState('')
  const [sfxClip, setSfxClip] = useState<Clip | null>(null)
  const [dock, setDock] = useState(() => Math.max(MIN_DOCK, Math.round(innerHeight * 0.35)))
  const resize = useRef<{ y: number; h: number } | null>(null)
  const menuSource = menu?.clip.type === 'video' ? menu.clip.sourceNodeId : ''

  useEffect(() => {
    const url = menuSource && sourceUrl(menuSource)
    if (url) void waveform(url).then((peaks) => setSilent(peaks.length ? '' : menuSource))
  }, [menuSource])
  const sourceKey = useReel((s) => {
    if (!nodeId) return ''
    return s.edges.filter((e) => e.target === nodeId).map((e) => {
      const n = s.nodes.find((x) => x.id === e.source)
      return `${e.source}:${n ? currentOutput(n) ?? '' : ''}`
    }).sort().join('|')
  })

  useEffect(() => {
    if (!nodeId) return
    const node = nodeById(nodeId)
    if (!node) return
    let alive = true
    void connectedSources(node).then((sources) => {
      if (!alive) return
      const cur = useEdit.getState().tl
      const next = syncSources(cur, sources, cur.clips.length ? useEdit.getState().time : undefined)
      const changed = JSON.stringify(next.clips) !== JSON.stringify(cur.clips)
        || next.videoSourceNodeIds.join() !== cur.videoSourceNodeIds.join()
        || next.audioSourceNodeIds.join() !== cur.audioSourceNodeIds.join()
      if (changed) useEdit.getState().sync(next)
    })
    return () => { alive = false }
  }, [nodeId, sourceKey])

  const target = targetClip(tl, selected, time)
  const splittable = !!target && canSplit(target, time)

  const apply = (next: Timeline) => commit(forgetUnused(tl, next))
  const splitHere = () => {
    if (!target) return
    const next = split(tl, target.id, time)
    const right = next.clips.find((c) => !tl.clips.some((o) => o.id === c.id) && c.sourceNodeId === target.sourceNodeId && c.startTime > target.startTime)
    apply(next)
    setPlaying(false)
    if (right) useEdit.getState().select([right.id])
  }
  const cutHere = (side: 'left' | 'right') => {
    if (!target) return
    const next = cutAt(tl, target.id, time, side)
    commit(next)
    const kept = next.clips.find((c) => c.id === target.id)
    if (side !== 'left' || !kept) return
    useEdit.getState().select([kept.id])
    seek(kept.startTime)
  }

  const deleteSelection = () => {
    if (selectedText) {
      commit(compact({ ...tl, texts: tl.texts.filter((x) => x.id !== selectedText), subtitles: tl.subtitles.filter((x) => x.id !== selectedText) }))
      return selectText(null)
    }
    if (selectedCut) return commit(setTransition(tl, [selectedCut], undefined))
    const main = mainClips(tl)
    if (main.length && main.every((c) => selected.includes(c.id))) return notify(t('edit.keepOneMain'))
    if (selected.length) apply(removeClips(tl, selected))
    select([])
  }

  const addTransition = () => {
    if (panel !== 'transition' && !expanded) toggleExpanded()
    setPanel('transition')
  }

  const copyClip = () => {
    const { tl, selected } = useEdit.getState()
    const c = tl.clips.find((x) => x.id === selected[0])
    if (!c) return notify(t('edit.selectOneVideo'))
    if (c.type !== 'video') return notify(t('edit.copyVideoOnly'))
    clipboard.current = c
    notify(t('edit.copied'))
  }

  const paste = () => {
    const c = clipboard.current
    const { tl, time } = useEdit.getState()
    if (!c) return notify(t('edit.clipboardEmpty'))
    if (tl.clips.filter((x) => x.type === 'video').length >= MAX_VIDEO_CLIPS) return notify(t('edit.maxClips', MAX_VIDEO_CLIPS))
    const before = mainClips(tl).find((x) => endOf(x) > time + 1e-9)
    const copy: Clip = { ...c, id: uuid(), zIndex: mainTrack(tl), startTime: before ? before.startTime - 1e-3 : videoEnd(tl), transitionIn: undefined }
    const next = compact({ ...tl, clips: [...tl.clips, copy] })
    commit(next)
    select([copy.id])
    seek(next.clips.find((x) => x.id === copy.id)!.startTime)
    notify(t('edit.pasted'))
  }

  const zoom = (k: number) => useEdit.setState({ tl: { ...tl, scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, tl.scale * k)) } })

  useEffect(() => {
    if (!nodeId) return
    const down = (e: KeyboardEvent) => {
      const key = e.code
      if (key !== 'Escape' && typing(e)) return
      const mod = e.ctrlKey || e.metaKey
      const s = useEdit.getState()
      const stop = () => { e.preventDefault(); e.stopPropagation() }
      if (key === 'Space') {
        stop()
        if (!s.playing && s.time >= videoEnd(s.tl) - END_SLACK) s.seek(0)
        return s.setPlaying(!s.playing)
      }
      if (key === 'Escape') {
        stop()
        if (exporting) return setExporting(false)
        if (menu) return setMenu(null)
        if (s.panel) return s.setPanel(null)
        if (s.selected.length || s.selectedText || s.selectedCut) return s.select([])
        return s.close()
      }
      if (key === 'Delete' || key === 'Backspace') { stop(); return deleteSelection() }
      if (mod && key === 'KeyZ') { stop(); return e.shiftKey ? s.redo() : s.undo() }
      if (mod && key === 'KeyY') { stop(); return s.redo() }
      if (mod && e.shiftKey && key === 'KeyS') {
        stop()
        const c = s.tl.clips.find((x) => x.id === s.selected[0])
        return c && s.commit(detachAudio(s.tl, c.id))
      }
      if (mod && key === 'KeyC') { stop(); return copyClip() }
      if (mod && key === 'KeyV') { stop(); return paste() }
      if (mod && (key === 'Equal' || key === 'NumpadAdd')) { stop(); return zoom(BUTTON_ZOOM_STEP) }
      if (mod && (key === 'Minus' || key === 'NumpadSubtract')) { stop(); return zoom(1 / BUTTON_ZOOM_STEP) }
      if (mod || e.altKey) e.stopPropagation()
    }
    document.addEventListener('keydown', down, true)
    return () => document.removeEventListener('keydown', down, true)
  })

  if (!nodeId) return null
  const total = videoEnd(tl)
  const vocalBlock = !menu ? undefined : menu.clip.sourceDuration > MAX_VOCAL_SOURCE ? t('edit.vocalLimit') : silent === menu.clip.sourceNodeId ? t('edit.noAudioTrack') : undefined
  const noSfx = sfxMissing()
  const slider = Math.round(((tl.scale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE)) * 100)

  const fullscreen = () => {
    if (!expanded) toggleExpanded()
    requestAnimationFrame(() => void document.querySelector('.cr-tl-stage')?.requestFullscreen())
  }

  return (
    <div className={`cr-tl-screen${expanded ? ' is-expanded' : ''}`} onContextMenu={(e) => e.preventDefault()}>
      {expanded && (
        <header className="cr-tl-top">
          <b>{t('edit.title')}</b>
          <span className="cr-gen-fill" />
          <ExportMenu nodeId={nodeId} open={exporting} setOpen={setExporting} />
          <button className="cr-tl-exit" title={t('edit.exit')} onClick={close}><IconClose /></button>
        </header>
      )}
      <div className="cr-tl-main">
        {panel === 'transition' && (
          <aside className="cr-tl-side is-library">
            <header>
              <b>{t('edit.transitionLibrary')}</b>
              <button title={t('edit.closePanel')} onClick={() => setPanel(null)}><IconClose size={14} /></button>
            </header>
            <TransitionLibrary />
          </aside>
        )}
        {expanded ? <div className="cr-tl-stage"><Preview /></div> : <span className="cr-gen-fill" />}
        {panel && (
          <aside className="cr-tl-side">
            {panel !== 'subtitle' && (
              <header>
                <b>{t(`edit.panel.${panel === 'clip' && tl.clips.find((c) => c.id === selected[0])?.type === 'audio' ? 'audio' : panel}`)}</b>
                <span className="cr-gen-fill" />
                {panel === 'text' && selectedText && <button title={t('home.delete')} onClick={deleteSelection}><IconTrash size={14} /></button>}
                {panel !== 'transition' && <button title={t('edit.closePanel')} onClick={() => setPanel(null)}><IconClose size={14} /></button>}
              </header>
            )}
            {panel === 'clip' && <ClipPanel />}
            {panel === 'transition' && <TransitionPanel />}
            {panel === 'text' && <TextPanel kind="text" />}
            {panel === 'subtitle' && <TextPanel kind="subtitle" />}
          </aside>
        )}
      </div>
      <div className="cr-tl-dock" style={{ height: dock }}>
        <div
          role="separator"
          aria-label={t('edit.dragHeight')}
          className="cr-tl-resize"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); resize.current = { y: e.clientY, h: dock } }}
          onPointerMove={(e) => resize.current && setDock(Math.max(MIN_DOCK, Math.min(Math.floor(innerHeight * 0.6), resize.current.h + resize.current.y - e.clientY)))}
          onPointerUp={() => { resize.current = null }}
        />
        <div className="cr-tl-bar">
          <div className="cr-tl-group">
            <button title={t('edit.undo')} disabled={!state.past.length} onClick={undo}><IconUndo /></button>
            <button title={t('edit.redo')} disabled={!state.future.length} onClick={redo}><IconRedo /></button>
            <button title={splittable ? t('edit.split') : t('edit.splitHint')} disabled={!splittable} onClick={splitHere}><IconSplit /></button>
            {(['left', 'right'] as const).map((side) => {
              const ok = !!target && canCut(target, time, side)
              const Icon = side === 'left' ? IconTrimLeft : IconTrimRight
              return (
                <button
                  key={side}
                  title={ok ? t(side === 'left' ? 'edit.cutLeft' : 'edit.cutRight') : t('edit.cutHint')}
                  disabled={!ok}
                  onClick={() => cutHere(side)}
                >
                  <Icon />
                </button>
              )
            })}
            <TrackAdd kind="text" />
            <TrackAdd kind="subtitle" />
            <button title={t('edit.addTransition')} className={panel === 'transition' ? 'is-active' : ''} onClick={addTransition}><IconTransition /></button>
          </div>
          <div className="cr-tl-transport">
            <span className="cr-tl-time">{clock(time)}</span>
            <button
              className="cr-tl-play"
              title={playing ? t('edit.pause') : t('edit.play')}
              onClick={() => { if (!playing && time >= total - END_SLACK) seek(0); setPlaying(!playing) }}
            >
              {playing ? <IconPause /> : <IconPlay />}
            </button>
            <span className="cr-tl-time">{clock(total)}</span>
            <button title={t('edit.fullscreen')} onClick={fullscreen}><IconFullscreen /></button>
          </div>
          <div className="cr-tl-group is-end">
            <button title={snap ? t('edit.snapOff') : t('edit.snapOn')} className={snap ? 'is-active' : ''} onClick={toggleSnap}><IconMagnet size={16} /></button>
            <button title={t('edit.zoomOut')} onClick={() => zoom(1 / BUTTON_ZOOM_STEP)}><IconMinus /></button>
            <input
              className="cr-tl-zoom"
              type="range"
              min={0}
              max={100}
              value={slider}
              onChange={(e) => useEdit.setState({ tl: { ...tl, scale: MIN_SCALE + (Number(e.target.value) / 100) * (MAX_SCALE - MIN_SCALE) } })}
            />
            <button title={t('edit.zoomIn')} onClick={() => zoom(BUTTON_ZOOM_STEP)}><IconPlus /></button>
            <button title={expanded ? t('edit.collapsePreview') : t('edit.expandPreview')} onClick={toggleExpanded}>{expanded ? <IconCollapse size={16} /> : <IconExpand size={16} />}</button>
            {!expanded && <button className="cr-tl-exit" title={t('edit.exit')} onClick={close}><IconClose size={16} /></button>}
          </div>
        </div>
        <Tracks onContext={(at, clip) => setMenu({ at, clip })} />
      </div>
      {state.toast && <div className="cr-tl-toast">{state.toast}</div>}
      {sfxClip && <SfxDialog onClose={() => setSfxClip(null)} onSubmit={(sound) => { void separateVocals(nodeId, sfxClip, 'sfx', sound); setSfxClip(null) }} />}
      {menu && (
        <div className="cr-tl-menu-back" onPointerDown={() => setMenu(null)}>
          <div className="cr-zoom-menu cr-tl-menu" style={{ left: menu.at.x, top: menu.at.y }} onPointerDown={(e) => e.stopPropagation()}>
            {menu.clip.type === 'video' && !menu.clip.embedAudioMuted && (
              <>
                <div className="cr-tl-sub">
                  <button disabled={!!vocalBlock} title={vocalBlock}>{t('edit.vocalSplit')}<IconChevronRight /></button>
                  <div className="cr-zoom-menu cr-tl-submenu">
                    {(['vocals', 'instrumental'] as const).map((s) => <button key={s} onClick={() => { void separateVocals(nodeId, menu.clip, s); setMenu(null) }}>{t(`edit.keep.${s}`)}</button>)}
                    <button disabled={!!noSfx} title={noSfx} onClick={() => { setSfxClip(menu.clip); setMenu(null) }}>{t('edit.keep.sfx')}</button>
                  </div>
                </div>
                <button onClick={() => { commit(detachAudio(tl, menu.clip.id)); setMenu(null) }}>{t('edit.detachAudio')}</button>
              </>
            )}
            <button
              className="is-danger"
              disabled={menu.clip.type === 'video' && menu.clip.zIndex === mainTrack(tl) && mainClips(tl).length === 1}
              onClick={() => { apply(removeClips(tl, [menu.clip.id])); setMenu(null) }}
            >
              {t('home.delete')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
