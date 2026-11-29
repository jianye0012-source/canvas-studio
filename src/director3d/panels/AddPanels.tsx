import { useState } from 'react'

import { uploadFile } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import { IconChevronRight, IconCube, IconUpload } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { SPLAT_FORMATS } from '../../three/splat'
import { addLight, type LightKind } from '../commands'
import { addCameraFrom, addCharacterHere, addCrowdHere, addEmptyHere, addPropHere, cameraFromView, commit } from '../edit'
import { LIGHT_ASSETS } from '../lighting'
import { splatSpace } from '../pano3d'
import { scene } from '../store'
import { IconEmpty, IconImage, IconLight, IconPersonSmall, IconProp } from '../icons'
import { BODIES, CAMERA_PRESETS, GEOMETRY_ASSETS, LIBRARY_ASSETS, MODEL_FORMATS } from '../presets'
import { useDirector } from '../store'
import { NumberBox } from './fields'
import { MocapDialog } from './MocapDialog'

const ACCEPT = MODEL_FORMATS.map((f) => `.${f}`).join(',')
const SPLAT_ACCEPT = SPLAT_FORMATS.map((f) => `.${f}`).join(',')

function chooseFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
}

async function uploadModel(asCharacter: boolean) {
  const file = await chooseFile(asCharacter ? ACCEPT : `${ACCEPT},${SPLAT_ACCEPT}`)
  if (!file) return
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const splat = !asCharacter && SPLAT_FORMATS.includes(ext)
  if (!MODEL_FORMATS.includes(ext) && !splat) return useDirector.getState().notify(t('d3.unsupportedModel', MODEL_FORMATS.join(' / ')))
  useDirector.getState().notify(t('d3.uploading'))
  const url = await uploadFile(file, file.name)
  const name = file.name
  if (splat) return commit({ ...scene(), environment: { ...scene().environment, space: splatSpace(url, name) } })
  if (asCharacter) addCharacterHere('mannequin', { modelUrl: url, modelName: name, useMannequin: false })
  else addPropHere('model', { modelUrl: url, modelName: name, label: name.replace(/\.[^.]+$/, '') })
}

function Crowd() {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState(3)
  const [cols, setCols] = useState(3)
  const [spacing, setSpacing] = useState(1.2)
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
  return (
    <>
      <button ref={setAnchor} className="d3-list-item" onClick={() => setOpen(!open)}>
        <IconPersonSmall size={16} /><span>{t('d3.crowd', rows, cols)}</span><IconChevronRight />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="bottom" className="d3-menu d3-crowd">
        <label>{t('d3.crowdRows')}<NumberBox value={rows} digits={0} onChange={(n) => setRows(clamp(Math.round(n), 1, 10))} /></label>
        <label>{t('d3.crowdCols')}<NumberBox value={cols} digits={0} onChange={(n) => setCols(clamp(Math.round(n), 1, 10))} /></label>
        <label>{t('d3.crowdSpacing')}<NumberBox value={spacing} digits={1} onChange={(n) => setSpacing(clamp(n, 0.1, 10))} /></label>
        <div className="d3-crowd-foot">
          <span>{t('d3.crowdTotal', rows * cols)}</span>
          <button className="d3-primary" onClick={() => { addCrowdHere(rows, cols, spacing); setOpen(false) }}>{t('d3.add')}</button>
        </div>
      </Popover>
    </>
  )
}

function Geometry() {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const pick = (fn: () => void) => () => { fn(); setOpen(false) }
  return (
    <>
      <button ref={setAnchor} className={`d3-list-item${open ? ' is-on' : ''}`} onClick={() => setOpen(!open)}>
        <IconCube size={16} /><span>{t('d3.geometry')}</span><IconChevronRight />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="bottom" className="d3-menu">
        <button className="cr-menu-item" onClick={pick(() => void uploadModel(false))}><IconUpload size={14} />{t('d3.uploadFile')}</button>
        {GEOMETRY_ASSETS.map((id) => <button key={id} className="cr-menu-item" onClick={pick(() => addPropHere(id))}><IconCube size={14} />{t(`d3.prop.${id}`)}</button>)}
        <button className="cr-menu-item" onClick={pick(addEmptyHere)}><IconEmpty />{t('d3.addEmpty')}</button>
      </Popover>
    </>
  )
}

async function addImageBoard() {
  const file = await chooseFile('image/*')
  if (!file) return
  useDirector.getState().notify(t('d3.uploading'))
  addPropHere('image_board', { imageUrl: await uploadFile(file, file.name) })
}

function Library() {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const pick = (fn: () => void) => () => { fn(); setOpen(false) }
  return (
    <>
      <button ref={setAnchor} className={`d3-list-item${open ? ' is-on' : ''}`} onClick={() => setOpen(!open)}>
        <IconProp size={16} /><span>{t('d3.props')}</span><IconChevronRight />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="bottom" className="d3-menu d3-prop-menu">
        {LIBRARY_ASSETS.map((id) => <button key={id} className="cr-menu-item" onClick={pick(() => addPropHere(id))}><IconProp />{t(`d3.prop.${id}`)}</button>)}
        <button className="cr-menu-item" onClick={pick(() => void addImageBoard())}><IconImage size={14} />{t('d3.prop.image_board')}</button>
      </Popover>
    </>
  )
}

function Lights() {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const add = (id: LightKind) => {
    addLight(id)
    setOpen(false)
  }
  return (
    <>
      <button ref={setAnchor} className={`d3-list-item${open ? ' is-on' : ''}`} onClick={() => setOpen(!open)}>
        <IconLight size={16} /><span>{t('d3.lights')}</span><IconChevronRight />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="bottom" className="d3-menu">
        {LIGHT_ASSETS.map((id) => <button key={id} className="cr-menu-item" onClick={() => add(id)}><IconLight />{t(`d3.prop.${id}`)}</button>)}
      </Popover>
    </>
  )
}

function Mocap() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="d3-list-item" onClick={() => setOpen(true)}><IconPersonSmall size={16} /><span>{t('d3m.mocap.title')}</span></button>
      {open && <MocapDialog onClose={() => setOpen(false)} />}
    </>
  )
}

export function AddCharacterPanel() {
  return (
    <div className="d3-list">
      <button className="d3-list-item" onClick={() => void uploadModel(true)}><IconUpload size={16} /><span>{t('d3.localUpload')}</span></button>
      {BODIES.map((b) => <button key={b.id} className="d3-list-item" onClick={() => addCharacterHere(b.id)}><IconPersonSmall size={16} /><span>{t(`d3.body.${b.id}`)}</span></button>)}
      <Crowd />
      <Mocap />
      <Geometry />
      <Library />
      <Lights />
    </div>
  )
}

export function AddCameraPanel() {
  return (
    <div className="d3-cam-grid">
      <button className="d3-cam-tile" onClick={() => addCameraFrom(cameraFromView())}><CameraGlyph /><span>{t('d3.camFromView')}</span></button>
      {CAMERA_PRESETS.map((p) => (
        <button key={p.id} className="d3-cam-tile" onClick={() => addCameraFrom({ position: p.position, lookAt: p.lookAt, fov: p.fov })}>
          <CameraGlyph tilt={Math.atan2(p.lookAt.y - p.position.y, Math.hypot(p.lookAt.x - p.position.x, p.lookAt.z - p.position.z))} />
          <span>{t(`d3.cam.${p.id}`)}</span>
        </button>
      ))}
    </div>
  )
}

function CameraGlyph({ tilt = 0 }: { tilt?: number }) {
  return (
    <svg width="28" height="20" viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <g transform={`rotate(${(-tilt * 180) / Math.PI} 14 10)`}>
        <rect x="3" y="5" width="14" height="10" rx="2" />
        <path d="M17 8.5l6-3v9l-6-3" />
      </g>
    </svg>
  )
}
