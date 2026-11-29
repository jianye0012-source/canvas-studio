import { lazy, Suspense, useState, type DragEvent } from 'react'

import { uploadFile } from '../../../platform/gateway/api'
import { t } from '../../../platform/i18n'
import { uploadCanvas } from '../../../platform/media'
import type { Op } from '../../ops'
import { LOOKS, MAIN_DIRECTIONS, RIM_DIRECTIONS, type LightLook } from '../relight'
import { pickFiles } from '../../../ui/files'
import { IconClose } from '../../../ui/icons'
import { LightColor } from './LightColor'
import { Go, Panel } from '../../ui/Panel'
import '../../../styles/image-tools.css'

const LightSphere = lazy(() => import('./LightSphere'))

const WHITE = '#ffffff'
const LEVELS = [10, 25, 50, 75, 100]
const SMART_KEY = 'comfyreel-relight-smart'

function readSmart() {
  try { return localStorage.getItem(SMART_KEY) === '1' } catch { return false }
}

function saveSmart(on: boolean) {
  try { localStorage.setItem(SMART_KEY, on ? '1' : '0') } catch { }
}

function swatch(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  const fill = g.createRadialGradient(256, 154, 0, 256, 154, 420)
  fill.addColorStop(0, '#ffb03a')
  fill.addColorStop(0.4, '#e8421f')
  fill.addColorStop(0.85, '#1f5f63')
  g.fillStyle = fill
  g.fillRect(0, 0, 512, 512)
  return c
}

function Tip({ text }: { text: string }) {
  return <i className="cr-rl-tip" title={text}>?</i>
}

function Switch({ label, on, disabled, onChange }: { label: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <button role="switch" aria-label={label} aria-checked={on} disabled={disabled} className={`cr-rl-switch${on ? ' is-on' : ''}`} onClick={() => onChange(!on)}><span /></button>
}

export function LightPanel({ src, onApply }: { src: string; onApply: (op: Op) => void }) {
  const [front, setFront] = useState(false)
  const [direction, setDirection] = useState('front')
  const [scene, setScene] = useState(false)
  const [brightness, setBrightness] = useState(50)
  const [bright, setBright] = useState(false)
  const [color, setColor] = useState(WHITE)
  const [tinted, setTinted] = useState(false)
  const [rim, setRim] = useState(false)
  const [rimDir, setRimDir] = useState('back')
  const [smart, setSmart] = useState(readSmart)
  const [prompt, setPrompt] = useState('')
  const [ref, setRef] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const backlit = RIM_DIRECTIONS.includes(direction)
  const aim = (dir: string) => {
    setScene(true)
    setDirection(dir)
    if (RIM_DIRECTIONS.includes(dir)) setRim(false)
  }
  const reset = () => {
    setDirection('front'); setScene(false); setBrightness(50); setBright(false); setColor(WHITE); setTinted(false)
    setRim(false); setRimDir('back'); setPrompt(''); setRef(null)
  }
  const apply = async (look: LightLook) => {
    setDirection(look.direction ?? 'front')
    setScene(!!look.direction)
    setBrightness(look.brightness ?? 50)
    setBright(look.brightness !== undefined)
    setColor(look.color ?? WHITE)
    if (look.color) setTinted(true)
    setRim(false)
    setPrompt(look.prompt ?? '')
    setRef(look.swatch ? await uploadCanvas(swatch(), 'relight-swatch.png') : null)
  }
  const upload = async () => {
    const [file] = await pickFiles('image/*', false)
    if (file) setRef(file.url)
  }
  const drop = async (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'))
    if (file) setRef(await uploadFile(file, file.name))
  }
  const level = (v: number) => {
    setBright(true)
    setBrightness(LEVELS.reduce((best, l) => (Math.abs(v - l) < Math.abs(v - best) ? l : best)))
  }
  const text = prompt.trim()
  const reference = ref
  const ready = scene || bright || tinted || rim || !!text || !!reference
  const go = () => onApply({
    type: 'relight',
    ...(scene ? { direction } : {}),
    ...(scene && rim && !backlit ? { rim: rimDir } : {}),
    ...(bright ? { brightness } : {}),
    ...(tinted ? { color } : {}),
    ...(text ? { prompt: text } : {}),
    ...(reference ? { ref: reference } : {}),
  })
  return (
    <Panel title={t('relight.title')} className={`cr-rl${smart ? ' is-smart' : ''}`}>
      <div className="cr-rl-body">
        <div className={`cr-rl-stage${scene ? '' : ' is-idle'}`}>
          <div className="cr-rl-views">
            <button className={front ? '' : 'is-active'} onClick={() => setFront(false)}>{t('relight.perspective')}</button>
            <button className={front ? 'is-active' : ''} onClick={() => setFront(true)}>{t('relight.frontView')}</button>
          </div>
          <Suspense fallback={null}>
            <LightSphere src={src} direction={direction} rim={rim && !backlit ? rimDir : ''} color={tinted ? color : WHITE} front={front} onKey={aim} onRim={setRimDir} />
          </Suspense>
          <small>{t(`relight.dir.${direction}`)}{rim && !backlit ? ` · ${t('relight.rim')} ${t(`relight.dir.${rimDir}`)}` : ''}</small>
        </div>
        <div className="cr-rl-controls">
          <div className="cr-rl-head">
            <b>{t('relight.global')}</b>
            <label>{t('relight.smart')}<Switch label={t('relight.smart')} on={smart} onChange={(on) => { setSmart(on); saveSmart(on) }} /></label>
          </div>
          <div className="cr-rl-line">
            <span>{t('relight.brightness')}</span><Tip text={t('relight.brightnessTip')} />
            <input
              type="range"
              min={0}
              max={LEVELS.length - 1}
              step={1}
              value={LEVELS.indexOf(brightness)}
              onPointerDown={() => setBright(true)}
              onChange={(e) => { setBrightness(LEVELS[Number(e.target.value)]); setBright(true) }}
            />
            <input className={`cr-rl-level${bright ? '' : ' is-off'}`} type="number" min={10} max={100} value={brightness} onChange={(e) => level(Number(e.target.value) || 10)} />%
          </div>
          <div className="cr-rl-line">
            <span>{t('relight.color')}</span><Tip text={t('relight.colorTip')} />
            <LightColor value={color} active={tinted} onChange={setColor} onActivate={() => setTinted(true)} />
          </div>
          <h4>{t('relight.main')}</h4>
          <div className="cr-rl-dirs">
            {MAIN_DIRECTIONS.map((d) => <button key={d} className={scene && d === direction ? 'is-active' : ''} onClick={() => aim(d)}>{t(`relight.dir.${d}`)}</button>)}
          </div>
          <div className="cr-rl-line">
            <span>{t('relight.rim')}</span><Tip text={t('relight.rimTip')} />
            <Switch label={t('relight.rim')} on={rim && !backlit} disabled={backlit} onChange={setRim} />
          </div>
        </div>
        {smart && (
          <div className="cr-rl-smart">
            <b>{t('relight.smart')}</b>
            <div className="cr-rl-input">
              <textarea rows={3} value={prompt} placeholder={t('relight.promptHint')} onChange={(e) => setPrompt(e.target.value)} />
              {ref
                ? <div className="cr-rl-ref"><img src={ref} /><button title={t('relight.removeRef')} onClick={() => setRef(null)}><IconClose size={12} /></button></div>
                : (
                  <button
                    className={`cr-rl-ref is-empty${over ? ' is-over' : ''}`}
                    onClick={() => void upload()}
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(true) }}
                    onDragLeave={() => setOver(false)}
                    onDrop={(e) => { e.stopPropagation(); void drop(e) }}
                  ><b>+</b>{t('relight.ref')}</button>
                )}
            </div>
            <b>{t('relight.presets')}</b>
            <div className="cr-rl-looks">
              {LOOKS.map((l) => <button key={l.id} style={{ background: l.art }} onClick={() => void apply(l)}><span>{t(`relight.look.${l.id}`)}</span></button>)}
            </div>
          </div>
        )}
      </div>
      <div className="cr-rl-foot">
        <button className="cr-tp-reset" onClick={reset}>{t('relight.reset')}</button>
        <Go disabled={!ready} onClick={go} />
      </div>
    </Panel>
  )
}
