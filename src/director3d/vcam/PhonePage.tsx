import { useEffect, useRef, useState, type PointerEvent } from 'react'
import * as THREE from 'three'

import { t } from '../../platform/i18n'
import type { PhonePose, Quat } from './rig'
import { VcamSubscriber, type Signal } from './rtc'
import { VcamSocket, type SocketStatus, type VcamMessage } from './socket'
import '../../styles/vcam.css'

const SEND_MS = 1000 / 30
const D2R = Math.PI / 180
const SCREEN_FIX = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5))
const Z = new THREE.Vector3(0, 0, 1)

type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

function orientationQuat(e: DeviceOrientationEvent): Quat | null {
  if (e.alpha === null || e.beta === null || e.gamma === null) return null
  const angle = screen.orientation?.angle ?? 0
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e.beta * D2R, e.alpha * D2R, -e.gamma * D2R, 'YXZ'))
  q.multiply(SCREEN_FIX).multiply(new THREE.Quaternion().setFromAxisAngle(Z, -angle * D2R))
  return q.toArray() as Quat
}

function Stick({ label, onChange }: { label: string; onChange: (v: [number, number]) => void }) {
  const [knob, setKnob] = useState<[number, number]>([0, 0])
  const set = (v: [number, number]) => {
    setKnob(v)
    onChange([v[0], -v[1]])
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left - r.width / 2) / (r.width / 2)
    const y = (e.clientY - r.top - r.height / 2) / (r.height / 2)
    const len = Math.max(1, Math.hypot(x, y))
    set([x / len, y / len])
  }
  return (
    <div
      className="vc-stick"
      aria-label={label}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={move}
      onPointerUp={() => set([0, 0])}
      onPointerCancel={() => set([0, 0])}
    >
      <span style={{ transform: `translate(${knob[0] * 50}%, ${knob[1] * 50}%)` }} />
    </div>
  )
}

function HoldButton({ label, onDown, onUp }: { label: string; onDown: () => void; onUp: () => void }) {
  return <button onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onDown() }} onPointerUp={onUp} onPointerCancel={onUp}>{label}</button>
}

export function PhonePage() {
  const params = new URLSearchParams(location.hash.slice(1))
  const video = useRef<HTMLVideoElement>(null)
  const socket = useRef<VcamSocket | null>(null)
  const input = useRef({ q: [0, 0, 0, 1] as Quat, joy: [0, 0] as [number, number], look: [0, 0] as [number, number], elev: 0 })
  const [status, setStatus] = useState<SocketStatus>('connecting')
  const [paired, setPaired] = useState(false)
  const [gyro, setGyro] = useState(false)
  const [gyroNote, setGyroNote] = useState('')
  const [keepLevel, setKeepLevel] = useState(false)
  const [held, setHeld] = useState(false)
  const [stability, setStability] = useState(0.5)
  const [settings, setSettings] = useState(false)
  const [fov, setFov] = useState(50)
  const [recording, setRecording] = useState(false)
  const [preview, setPreview] = useState(false)
  const flags = useRef({ gyro, keepLevel, stability })
  flags.current = { gyro, keepLevel, stability }

  useEffect(() => {
    const session = params.get('s') ?? ''
    const token = params.get('t') ?? ''
    const send = (s: Signal) => socket.current?.send({ type: 'rtc', payload: s })
    const rtc = new VcamSubscriber(send, (stream) => {
      if (!video.current) return
      video.current.srcObject = stream
      setPreview(true)
    })
    const message = (m: VcamMessage) => {
      if (m.type === 'paired') setPaired(true)
      else if (m.type === 'peer-left') {
        setPaired(false)
        setPreview(false)
        rtc.close()
      } else if (m.type === 'state') {
        setRecording(!!m.recording)
        setFov(Number(m.fov) || 50)
      } else if (m.type === 'rtc') void rtc.signal(m.payload)
    }
    const s = new VcamSocket('phone', session, token, { message, status: setStatus })
    socket.current = s
    s.connect()
    const timer = setInterval(() => {
      const { q, joy, look, elev } = input.current
      const pose: PhonePose = { type: 'pose', t: performance.now(), q, joy, look, elev, ...flags.current }
      s.send(pose)
    }, SEND_MS)
    return () => {
      clearInterval(timer)
      rtc.close()
      s.close()
    }
  }, [])

  useEffect(() => {
    if (!gyro) return
    const on = (e: DeviceOrientationEvent) => {
      const q = orientationQuat(e)
      if (q) input.current.q = q
    }
    addEventListener('deviceorientation', on)
    return () => removeEventListener('deviceorientation', on)
  }, [gyro])

  const enableGyro = async () => {
    if (gyro) return setGyro(false)
    const Ctor = window.DeviceOrientationEvent as OrientationCtor | undefined
    if (!window.isSecureContext || !Ctor) return setGyroNote(t('d3v.gyroNeedsHttps'))
    if (Ctor.requestPermission && (await Ctor.requestPermission().catch(() => 'denied')) !== 'granted') return setGyroNote(t('d3v.gyroPermission'))
    setGyroNote('')
    setGyro(true)
  }
  const send = (m: VcamMessage) => socket.current?.send(m)
  const hold = (active: boolean) => {
    setHeld(active)
    send({ type: 'hold', active })
  }
  const connected = status === 'open' && paired
  return (
    <div className="vc-page">
      <video ref={video} className="vc-video" autoPlay muted playsInline style={{ visibility: preview ? 'visible' : 'hidden' }} />
      <header className="vc-head">
        <b>{t('d3v.title')}</b>
        <span className={connected ? 'is-on' : ''}>{status === 'rejected' ? t('d3v.startFailed') : connected ? t('d3v.paired') : t('d3v.starting')}</span>
        {recording && <i className="vc-rec">{t('d3v.recording')}</i>}
      </header>
      {gyroNote && <div className="vc-note">{gyroNote}</div>}
      {settings && (
        <div className="vc-settings">
          <b>{t('d3v.settings')}</b>
          <label>{t('d3v.stabilityValue', stability.toFixed(2))}<input type="range" min={0} max={1} step={0.05} value={stability} onChange={(e) => setStability(Number(e.target.value))} /></label>
          <label>
            FOV {Math.round(fov)}°
            <input type="range" min={15} max={90} step={1} value={fov} onChange={(e) => { setFov(Number(e.target.value)); send({ type: 'fov', value: Number(e.target.value) }) }} />
          </label>
          <button onClick={() => setSettings(false)}>{t('d3v.done')}</button>
        </div>
      )}
      <div className="vc-controls">
        <div className="vc-row">
          <button className={gyro ? 'is-on' : ''} onClick={() => void enableGyro()}>{t(gyro ? 'd3v.gyroReady' : 'd3v.enableGyro')}</button>
          <button className={keepLevel ? 'is-on' : ''} onClick={() => setKeepLevel(!keepLevel)}>{t('d3v.keepLevel')}</button>
          <button className={held ? 'is-on' : ''} onClick={() => hold(!held)}>{t(held ? 'd3v.unlock' : 'd3v.hold')}</button>
          <button className={settings ? 'is-on' : ''} onClick={() => setSettings(!settings)}>{t('d3v.settings')}</button>
        </div>
        <div className="vc-row is-pads">
          <Stick label="move" onChange={(v) => { input.current.joy = v }} />
          <div className="vc-mid">
            <button className={`vc-record${recording ? ' is-on' : ''}`} disabled={!connected} onClick={() => send({ type: 'record', action: recording ? 'stop' : 'start' })}>
              {t(recording ? 'd3v.stopRecord' : 'd3v.startRecord')}
            </button>
            <HoldButton label={t('d3v.releaseToCalibrate')} onDown={() => hold(true)} onUp={() => { send({ type: 'recenter' }); hold(false) }} />
            <div className="vc-elev">
              <HoldButton label={t('d3v.up')} onDown={() => { input.current.elev = 1 }} onUp={() => { input.current.elev = 0 }} />
              <HoldButton label={t('d3v.down')} onDown={() => { input.current.elev = -1 }} onUp={() => { input.current.elev = 0 }} />
            </div>
          </div>
          {gyro ? <div className="vc-stick is-off" /> : <Stick label="look" onChange={(v) => { input.current.look = v }} />}
        </div>
      </div>
    </div>
  )
}
