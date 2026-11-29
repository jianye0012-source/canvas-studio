import { t } from '../../platform/i18n'
import { IconUpload } from '../../ui/icons'
import { uploadPanorama } from '../canvas'
import { commit } from '../edit'
import { ASPECTS } from '../model'
import { scene, useDirector } from '../store'
import { PanoramaSources } from './PanoramaSources'

const ASPECT_LABELS = ['auto', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16']

export function PanoramaPanel() {
  const nodeId = useDirector((s) => s.nodeId)
  const upload = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file || !nodeId) return
      useDirector.getState().notify(t('d3.uploading'))
      await uploadPanorama(nodeId, file)
      useDirector.getState().notify(t('d3.panoramaConnected'))
    }
    input.click()
  }
  return (
    <div className="d3-list">
      <button className="d3-list-item" onClick={upload}><IconUpload size={16} /><span>{t('d3.localUpload')}</span></button>
      <PanoramaSources />
    </div>
  )
}

export function AspectPanel() {
  const { composition, view } = useDirector()
  if (!composition) return null
  const enabled = view === 'camera'
  return (
    <div className="d3-aspect">
      {!enabled && <div className="d3-empty-hint">{t('d3.aspectNeedsCamera')}</div>}
      <div className="d3-aspect-grid">
        {ASPECTS.map((ar, i) => {
          const [w, h] = ar === null ? [30, 22] : ar >= 1 ? [34, 34 / ar] : [34 * ar, 34]
          return (
            <button key={i} disabled={!enabled} className={`d3-aspect-tile${composition.aspectRatio === ar ? ' is-on' : ''}`} onClick={() => commit({ ...scene(), aspectRatio: ar })}>
              <span className="d3-aspect-box"><i style={{ width: w, height: h, borderStyle: ar === null ? 'dashed' : 'solid' }} /></span>
              <span>{ar === null ? t('d3.aspectAuto') : ASPECT_LABELS[i]}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
