import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { IconClose, IconImage, IconTrash, IconVideo } from '../../ui/icons'
import { shotToGeneration } from '../commands'
import { commit } from '../edit'
import { IconFullscreen, IconSend } from '../icons'
import type { Camera, Composition, Screenshot } from '../model'
import { PreciseToggle } from '../precise'
import { sendShots } from '../shots'
import { scene, useDirector } from '../store'
import '../../styles/director3d.css'

function ShotPreview({ title, url, onClose }: { title: string; url: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const el = box.current!
    const change = () => setFullscreen(document.fullscreenElement === el)
    el.addEventListener('fullscreenchange', change)
    return () => el.removeEventListener('fullscreenchange', change)
  }, [])
  const toggle = () => (fullscreen ? document.exitFullscreen() : box.current!.requestFullscreen())
  return createPortal(
    <div className="d3m-preview-mask" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div ref={box} className="d3m-preview" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>{title}</b>
          <button onClick={() => void toggle()} title={t(fullscreen ? 'd3m.shot.exitFullscreen' : 'd3m.shot.fullscreen')}><IconFullscreen /></button>
          <button onClick={onClose} aria-label={t('d3m.shot.close')}><IconClose size={16} /></button>
        </header>
        <div className="d3m-preview-body"><img src={url} alt={title} /></div>
      </div>
    </div>,
    document.body,
  )
}

export const removeShot = (c: Composition, cameraId: string, shotId: string): Composition =>
  ({ ...c, cameras: c.cameras.map((e) => (e.id === cameraId ? { ...e, screenshots: e.screenshots.filter((s) => s.id !== shotId) } : e)) })

export const clearShots = (c: Composition): Composition => ({ ...c, cameras: c.cameras.map((e) => ({ ...e, screenshots: [] })) })

export function CameraShots({ camera, title }: { camera: Camera; title?: string }) {
  const [full, setFull] = useState<{ title: string; url: string } | null>(null)
  const onOpen = (title: string, url: string) => setFull({ title, url })
  const name = (s: Screenshot) => `${camera.label}-${s.label}`
  const generate = (s: Screenshot, video: boolean) => void shotToGeneration(camera.id, s.id, video ? 'video' : 'image')
  return (
    <section className="d3-shot-group">
      {title && <div className="d3-shot-group-title">{title}</div>}
      <div className="d3-shot-grid">
        {camera.screenshots.map((s) => (
          <figure key={s.id} className="d3-shot">
            <img src={s.imageUrl} onClick={() => onOpen(name(s), s.imageUrl)} />
            <div className="d3-shot-acts">
              <button title={t('d3.sendToCanvas')} aria-label={t('d3.sendShot', name(s))} onClick={() => sendShots(camera.id, [s])}><IconSend /></button>
              <button title={t('d3g.toImage')} aria-label={t('d3g.toImage')} onClick={() => generate(s, false)}><IconImage size={14} /></button>
              <button title={t('d3g.toVideo')} aria-label={t('d3g.toVideo')} onClick={() => generate(s, true)}><IconVideo size={14} /></button>
              <button title={t('d3.delete')} onClick={() => commit(removeShot(scene(), camera.id, s.id))}><IconTrash size={14} /></button>
              <button title={t('d3m.shot.fullscreen')} aria-label={t('d3m.shot.fullscreenView', name(s))} onClick={() => onOpen(name(s), s.imageUrl)}><IconFullscreen /></button>
            </div>
            <figcaption>{name(s)}</figcaption>
          </figure>
        ))}
      </div>
      {full && <ShotPreview title={full.title} url={full.url} onClose={() => setFull(null)} />}
    </section>
  )
}

export function ShotsTab() {
  const composition = useDirector((s) => s.composition)
  const [asking, setAsking] = useState(false)
  const shot = (composition?.cameras ?? []).filter((e) => e.screenshots.length)
  return (
    <div className="d3-shots">
      <div className="d3-section-title">{t('d3.tabShots')}<PreciseToggle /></div>
      {!shot.length && <div className="d3-empty-hint">{t('d3.noShots')}</div>}
      {shot.map((camera) => <CameraShots key={camera.id} camera={camera} title={t('d3.cameraShots', camera.label)} />)}
      <footer className="d3-shot-foot">
        <div className="d3-shot-clear">
          {asking && (
            <div className="d3-confirm-pop" role="alertdialog">
              <p>{t('d3.clearShotsConfirm')}</p>
              <div>
                <button onClick={() => setAsking(false)}>{t('d3c.cancel')}</button>
                <button className="d3-danger" onClick={() => { commit(clearShots(scene())); setAsking(false) }}>{t('d3.confirm')}</button>
              </div>
            </div>
          )}
          <button disabled={!shot.length} onClick={() => setAsking(true)}>{t('d3.clearShots')}</button>
        </div>
        <button className="d3-primary" disabled={!shot.length} onClick={() => shot.forEach((e) => sendShots(e.id, e.screenshots))}>{t('d3.sendToCanvas')}</button>
      </footer>
    </div>
  )
}
