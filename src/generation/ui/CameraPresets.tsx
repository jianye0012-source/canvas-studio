import { useEffect, useRef, useState, type RefObject } from 'react'

import {
  addMove,
  ANGLE,
  CAMERA_ANGLES,
  CAMERA_MAX,
  cameraName,
  cameraPreview,
  camerasDeferred,
  CUSTOM,
  insertCamera,
  loadCameraPresets,
  removeMove,
  toggleCameraFavorite,
  useCameraPanel,
  useCameraPresets,
} from '../cameraPresets'
import { t } from '../../platform/i18n'
import { CAMERA_PROMPTS } from '../models'
import { useReel, type NodeOf } from '../../canvas/store'
import { IconSearch, IconTrash, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { IconStar, IconStarFilled } from './icons'
import { placeCaret, selectionOf } from './promptDom'
import '../../styles/generation.css'

const IconMovie = ({ size = 14 }: { size?: number }) => stroke(size, <><rect x="2.5" y="5.5" width="11" height="9" rx="1.5" /><path d="M13.5 9l4-2.2v6.4l-4-2.2" /></>)

type Tab = 'official' | 'custom' | 'favorite'

const MOVES = Object.keys(CAMERA_PROMPTS).filter(Boolean)
const ANGLES = Object.keys(CAMERA_ANGLES).map((k) => `${ANGLE}${k}`)

function NewMove({ onDone }: { onDone: (key?: string) => void }) {
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [warn, setWarn] = useState(false)
  const save = () => {
    if (!prompt.trim()) return setWarn(true)
    onDone(addMove(name.trim() || prompt.trim().slice(0, 16), prompt.trim()))
  }
  return (
    <div className="cr-cam-new">
      <label>{t('cam.name')}<input value={name} maxLength={24} placeholder={t('cam.name')} onChange={(e) => setName(e.target.value)} /></label>
      <label>{t('cam.prompt')}<textarea rows={3} value={prompt} placeholder={t('cam.promptHint')} onChange={(e) => { setPrompt(e.target.value); setWarn(false) }} /></label>
      {warn && <small>{t('cam.promptWarn')}</small>}
      <div><button onClick={() => onDone()}>{t('cam.cancel')}</button><button className="is-primary" onClick={save}>{t('cam.save')}</button></div>
    </div>
  )
}

export function CameraChip({ node, area }: { node: NodeOf<'video'>; area: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLButtonElement>(null)
  const panel = useCameraPanel()
  const open = panel.node === node.id
  const [tab, setTab] = useState<Tab>('official')
  const [group, setGroup] = useState<'move' | 'angle'>('move')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const { custom, favorites } = useCameraPresets()
  useEffect(() => { if (open) void loadCameraPresets() }, [open])
  const cameras = node.data.settings.cameras ?? []
  const blocked = !!node.data.settings.effect
  const close = () => useCameraPanel.setState({ node: null, replace: null })
  const mode = node.data.settings.mode
  useEffect(() => { if (camerasDeferred(mode) && useCameraPanel.getState().node === node.id) useCameraPanel.setState({ node: null, replace: null }) }, [mode, node.id])
  const set = (key: string) => {
    const { settings, prompt } = node.data
    if (panel.replace !== null && panel.replace <= cameras.length) {
      useReel.getState().patch(node.id, { settings: { ...settings, cameras: cameras.map((c, i) => (i === panel.replace! - 1 ? key : c)) } })
      return close()
    }
    if (cameras.length >= CAMERA_MAX) return toast(t('pchip.max', CAMERA_MAX))
    const el = area.current
    const [made, caret] = insertCamera(prompt, (el && selectionOf(el)?.[0]) ?? prompt.length, cameras.length + 1)
    useReel.getState().patch(node.id, { prompt: made, settings: { ...settings, cameras: [...cameras, key] } })
    close()
    setTimeout(() => { if (el) { el.focus(); placeCaret(el, caret) } })
  }
  const keys = tab === 'official' ? (group === 'move' ? MOVES : ANGLES) : tab === 'custom' ? custom.map((m) => `${CUSTOM}${m.id}`) : favorites
  const shown = keys.filter((k) => cameraName(k).toLowerCase().includes(query.trim().toLowerCase()))
  const remove = (key: string) => {
    if (confirm(t('cam.deleteConfirm', cameraName(key)))) removeMove(key)
  }
  return (
    <>
      <button
        ref={ref}
        className={`cr-chip${open || cameras.length ? ' is-open' : ''}${blocked ? ' is-blocked' : ''}`}
        title={blocked ? t('pchip.effectBlocksCamera') : undefined}
        onClick={() => (blocked ? toast(t('pchip.effectSet')) : open ? close() : useCameraPanel.setState({ node: node.id, replace: null }))}
      >
        <IconMovie />{t('gen.camera')}
      </button>
      <Popover anchor={ref.current} open={open} onClose={close} className="cr-cam">
        <nav className="cr-cam-tabs">
          {(['official', 'custom', 'favorite'] as Tab[]).map((k) => (
            <button key={k} className={tab === k ? 'is-active' : ''} onClick={() => { setTab(k); setCreating(false) }}>{t(`cam.tab.${k}`)}</button>
          ))}
        </nav>
        <div className="cr-cam-search"><IconSearch size={14} /><input value={query} placeholder={t('cam.search')} onChange={(e) => setQuery(e.target.value)} /></div>
        {tab === 'official' && (
          <div className="cr-cam-groups">
            {(['move', 'angle'] as const).map((g) => <button key={g} className={group === g ? 'is-active' : ''} onClick={() => setGroup(g)}>{t(`cam.group.${g}`)}</button>)}
          </div>
        )}
        {creating
          ? <NewMove onDone={(key) => { setCreating(false); if (key) set(key) }} />
          : (
            <div className="cr-cam-list">
              {tab === 'custom' && <button className="cr-cam-add" onClick={() => setCreating(true)}>+ {t('cam.new')}</button>}
              {shown.map((k) => (
                <div key={k} className={`cr-cam-item${panel.replace !== null && cameras[panel.replace - 1] === k ? ' is-active' : ''}${cameraPreview(k) ? ' has-preview' : ''}`}>
                  {cameraPreview(k) && <img src={cameraPreview(k)} alt="" loading="lazy" decoding="async" onClick={() => set(k)} />}
                  <button className="cr-cam-pick" onClick={() => set(k)}>{cameraName(k)}</button>
                  <button
                    title={t(favorites.includes(k) ? 'cam.unfavorite' : 'cam.favorite')}
                    className={favorites.includes(k) ? 'is-fav' : ''}
                    onClick={() => toggleCameraFavorite(k)}
                  >{favorites.includes(k) ? <IconStarFilled size={14} /> : <IconStar size={14} />}</button>
                  {k.startsWith(CUSTOM) && <button title={t('cam.delete')} onClick={() => remove(k)}><IconTrash size={14} /></button>}
                </div>
              ))}
              {!shown.length && tab !== 'custom' && <p>{t('cam.empty')}</p>}
            </div>
          )}
      </Popover>
    </>
  )
}
