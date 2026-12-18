import { useState, type ReactNode } from 'react'

import { uploadFile } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import { ReferenceGallery } from '../../library/ui/ReferenceGallery'
import { IconChevronRight, IconCube, IconUpload } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { SPLAT_FORMATS, useSplat } from '../../three/splat'
import { addLight } from '../commands'
import { addCameraFrom, addCharacterHere, addCrowdHere, addEmptyHere, addPropHere, cameraFromView, commit } from '../edit'
import { LIGHT_ASSETS } from '../lighting'
import { splatSpace } from '../pano3d'
import { scene } from '../store'
import { IconEmpty, IconImage, IconLight, IconPersonSmall, IconProp } from '../icons'
import { BODIES, CAMERA_PRESETS, GEOMETRY_ASSETS, LIBRARY_ASSETS, MODEL_FORMATS } from '../presets'
import { useDirector } from '../store'
import { NumberBox } from './fields'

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

const SPLAT_PROPS = ['x', 'y', 'z', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3', 'opacity']
const LARGE_SPLAT = 150 * 1024 * 1024

/** A PLY holds a gaussian splat when its vertices carry position, scale, rotation, opacity and a colour, or when it is a chunk-packed splat. */
export function gaussianPly(header: string): boolean {
  const h = header.toLowerCase()
  const all = (props: string[]) => props.every((p) => new RegExp(`(?:^|\\n)property\\s+[^\\n\\r]*\\s${p}(?:\\s|$)`).test(h))
  const plain = all(SPLAT_PROPS) && (all(['f_dc_0', 'f_dc_1', 'f_dc_2']) || all(['red', 'green', 'blue']))
  const packed = h.includes('element chunk') && all(['packed_position', 'packed_rotation', 'packed_scale', 'packed_color'])
  return h.includes('ply') && h.includes('element vertex') && (plain || packed)
}

export async function splatFileOk(file: File, ext: string): Promise<boolean> {
  if (ext !== 'ply') return true
  const text = await file.slice(0, 262144).text().catch(() => '')
  const end = text.indexOf('end_header')
  return end >= 0 && gaussianPly(text.slice(0, end))
}

const loaded = () => new Promise<boolean>((resolve) => {
  if (!useSplat.getState().loading) return resolve(!useSplat.getState().failed)
  const stop = useSplat.subscribe((s) => {
    if (s.loading) return
    stop()
    resolve(!s.failed)
  })
})

async function addSplat(file: File, ext: string) {
  const { notify } = useDirector.getState()
  if (!(await splatFileOk(file, ext))) return notify(t('d3m.splat.notSplat'))
  const url = await upload(file, file.size >= LARGE_SPLAT ? t('d3m.splat.large') : undefined)
  if (!url) return
  const before = scene().environment.space
  commit({ ...scene(), environment: { ...scene().environment, space: splatSpace(url, file.name) } })
  if (await loaded()) return
  if (scene().environment.space?.url === url) commit({ ...scene(), environment: { ...scene().environment, space: before } })
  notify(t('d3m.splat.loadFailed'))
}

export async function upload(file: File, note?: string): Promise<string | null> {
  const { notify } = useDirector.getState()
  notify(note ?? t('d3.uploading'))
  try {
    return await uploadFile(file, file.name)
  } catch (e) {
    notify(t('d3.uploadFailed', e instanceof Error ? e.message : String(e)))
    return null
  }
}

async function uploadModel(asCharacter: boolean) {
  const file = await chooseFile(asCharacter ? ACCEPT : `${ACCEPT},${SPLAT_ACCEPT}`)
  if (!file) return
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const splat = !asCharacter && SPLAT_FORMATS.includes(ext)
  if (!MODEL_FORMATS.includes(ext) && !splat) return useDirector.getState().notify(t('d3.unsupportedModel', MODEL_FORMATS.join(' / ')))
  if (splat) return addSplat(file, ext)
  const url = await upload(file)
  if (!url) return
  const name = file.name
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
      <button ref={setAnchor} className={`d3-list-item${open ? ' is-on' : ''}`} onClick={() => setOpen(!open)}>
        <IconPersonSmall size={16} /><span>{t('d3.crowd', rows, cols)}</span><IconChevronRight />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="bottom" className="d3-menu d3-crowd">
        <div className="d3-crowd-head"><b>{t('d3.crowdTitle')}</b><span>{t('d3.crowdTotal', rows * cols)}</span></div>
        <label>{t('d3.crowdRows')}<NumberBox value={rows} digits={0} onChange={(n) => setRows(clamp(Math.round(n), 1, 10))} /></label>
        <label>{t('d3.crowdCols')}<NumberBox value={cols} digits={0} onChange={(n) => setCols(clamp(Math.round(n), 1, 10))} /></label>
        <label>{t('d3.crowdSpacing')}<NumberBox value={spacing} digits={1} onChange={(n) => setSpacing(clamp(Math.round(n * 10) / 10, 0.1, 10))} /></label>
        <div className="d3-crowd-foot">
          <button onClick={() => setOpen(false)}>{t('d3.cancel')}</button>
          <button className="d3-primary" onClick={() => { addCrowdHere(rows, cols, spacing); setOpen(false) }}>{t('d3.add')}</button>
        </div>
      </Popover>
    </>
  )
}

async function addImageBoard() {
  const file = await chooseFile('image/*')
  const imageUrl = file && (await upload(file))
  if (imageUrl) addPropHere('image_board', { imageUrl })
}

/** A group of items that opens in place under its row, as the original's geometry list does; adding keeps it open. */
function Fold({ id, open, onToggle, icon, label, children }: { id: string; open: string | null; onToggle: (id: string) => void; icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <>
      <button className={`d3-list-item${open === id ? ' is-on' : ''}`} aria-expanded={open === id} onClick={() => onToggle(id)}>
        {icon}<span>{label}</span><IconChevronRight />
      </button>
      {open === id && <div className="d3-fold">{children}</div>}
    </>
  )
}

export function AddCharacterPanel() {
  const [open, setOpen] = useState<string | null>(null)
  const [gallery, setGallery] = useState(false)
  const fold = { open, onToggle: (id: string) => setOpen(open === id ? null : id) }
  const item = (key: string, icon: ReactNode, label: string, run: () => void) => <button key={key} className="d3-list-item" onClick={run}>{icon}<span>{label}</span></button>
  return (
    <>
      <div className="d3-list">
        <button className="d3-list-item" onClick={() => void uploadModel(true)}><IconUpload size={16} /><span>{t('d3.localUpload')}</span></button>
        {BODIES.map((b) => <button key={b.id} className="d3-list-item" onClick={() => addCharacterHere(b.id)}><IconPersonSmall size={16} /><span>{t(`d3.body.${b.id}`)}</span></button>)}
        <Crowd />
        <Fold id="geometry" {...fold} icon={<IconCube size={16} />} label={t('d3.geometry')}>
          {item('upload', <IconUpload size={14} />, t('d3.uploadFile'), () => void uploadModel(false))}
          {GEOMETRY_ASSETS.map((id) => item(id, <IconCube size={14} />, t(`d3.prop.${id}`), () => addPropHere(id)))}
          {item('empty', <IconEmpty />, t('d3.addEmpty'), addEmptyHere)}
        </Fold>
        <Fold id="props" {...fold} icon={<IconProp size={16} />} label={t('d3.props')}>
          {LIBRARY_ASSETS.map((id) => item(id, <IconProp />, t(`d3.prop.${id}`), () => addPropHere(id)))}
          {item('image_board', <IconImage size={14} />, t('d3.prop.image_board'), () => void addImageBoard())}
          {item('gallery', <IconImage size={14} />, t('gallery.title'), () => setGallery(true))}
        </Fold>
        <Fold id="lights" {...fold} icon={<IconLight size={16} />} label={t('d3.lights')}>
          {LIGHT_ASSETS.map((id) => item(id, <IconLight />, t(`d3.prop.${id}`), () => addLight(id)))}
        </Fold>
      </div>
      {gallery && <ReferenceGallery onClose={() => setGallery(false)} />}
    </>
  )
}

export function AddCameraPanel() {
  return (
    <div className="d3-cam-grid">
      <button className="d3-cam-tile" onClick={() => addCameraFrom(cameraFromView())}><CameraGlyph /><span>{t('d3.camFromView')}</span></button>
      {CAMERA_PRESETS.map((p) => (
        <button key={p.id} className="d3-cam-tile" onClick={() => addCameraFrom({ position: p.position, lookAt: p.lookAt, fov: p.fov })}>
          <CameraGlyph />
          <span>{t(`d3.cam.${p.id}`)}</span>
        </button>
      ))}
    </div>
  )
}

/** Every tile shows the same camera, as in the original. */
function CameraGlyph() {
  return (
    <svg width="28" height="20" viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <rect x="3" y="5" width="14" height="10" rx="2" />
      <path d="M17 8.5l6-3v9l-6-3" />
    </svg>
  )
}
