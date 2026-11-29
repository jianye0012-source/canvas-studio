import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

import { t } from '../../platform/i18n'
import { cameraPose } from '../cameraPose'
import { MAX_DURATION } from '../model'
import { scene, useDirector } from '../store'
import { useTimeline } from '../timelineState'
import { VcamRig, type PhonePose } from './rig'
import { VcamPublisher } from './rtc'
import { randomId, VcamSocket, type VcamMessage } from './socket'
import { importTake, Take } from './take'
import '../../styles/director3d.css'

interface Info { ips: string[]; port: number; lan: boolean; tls: boolean; phone_port: number | null; phone_busy?: number[] }
type Phase = 'preparing' | 'starting' | 'ready' | 'unsupported' | 'error'

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]']

function phoneLink(origin: string, session: string, token: string) {
  return `${origin}/comfyreel/?vcam=1#${new URLSearchParams({ s: session, t: token })}`
}

function lanOrigin(info: Info) {
  const host = LOOPBACK.includes(location.hostname) && info.ips[0] ? info.ips[0] : location.hostname
  return `${location.protocol}//${host}${location.port ? `:${location.port}` : ''}`
}

function phoneOrigin(info: Info) {
  if (info.phone_port) return `https://${info.ips[0]}:${info.phone_port}`
  return info.lan ? lanOrigin(info) : location.origin
}

export function PhoneCamera({ cameraId, disabled }: { cameraId: string; disabled: boolean }) {
  const [phase, setPhase] = useState<Phase>('preparing')
  const [info, setInfo] = useState<Info | null>(null)
  const [link, setLink] = useState('')
  const [paired, setPaired] = useState(false)
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const live = useRef<{
    rig: VcamRig | null
    take: Take | null
    socket: VcamSocket | null
    stopTimer: number
    loop: boolean
    send: (m: VcamMessage) => void
  }>({ rig: null, take: null, socket: null, stopTimer: 0, loop: true, send: () => {} })

  const takeCount = () => scene().animation.cameraTracks.filter((tr) => tr.name.startsWith(t('d3v.trackName', '').trim())).length

  const stopRecording = () => {
    const l = live.current
    const take = l.take
    if (!take) return
    clearTimeout(l.stopTimer)
    if (l.rig) take.push(l.rig.pose(), true)
    l.take = null
    setRecording(false)
    useTimeline.getState().set({ playing: false, loop: l.loop })
    const { commit, notify } = useDirector.getState()
    const next = importTake(scene(), take, t('d3v.trackName', takeCount() + 1))
    if (next) commit(next)
    notify(t(next ? 'd3v.imported' : 'd3v.takeEmpty'))
    l.send({ type: 'state', recording: false, fov: l.rig?.fovTarget ?? 50, takeCount: takeCount() })
  }

  const startRecording = () => {
    const l = live.current
    const { time, loop, set } = useTimeline.getState()
    const room = MAX_DURATION - time
    if (room <= 0.05) return useDirector.getState().notify(t('d3v.noRoom'))
    if (!l.rig || l.take) return
    l.take = new Take(time)
    l.take.push(l.rig.pose(), true)
    l.loop = loop
    set({ playing: true, loop: false })
    l.stopTimer = window.setTimeout(stopRecording, room * 1000)
    setRecording(true)
    l.send({ type: 'state', recording: true, fov: l.rig.fovTarget, takeCount: takeCount() })
  }

  useEffect(() => {
    if (disabled) return
    const engine = useDirector.getState().engine
    const l = live.current
    let rtc: VcamPublisher | null = null
    let lanIp = ''
    let closed = false
    const fail = (message: string) => {
      setPhase('error')
      setError(message)
    }
    const frame = (dt: number) => {
      if (!l.rig) return
      l.rig.advance(dt)
      engine!.drive(l.rig.pose())
      l.take?.push(l.rig.pose())
    }
    const message = (m: VcamMessage) => {
      const rig = l.rig
      if (m.type === 'paired') {
        const cam = scene().cameras.find((e) => e.id === cameraId)
        if (!cam || !engine) return
        const pose = cameraPose(scene(), cam)
        const ahead = pose.lookAt ?? pose.position.clone().add(new THREE.Vector3(0, 0, -10).applyQuaternion(pose.quaternion))
        l.rig = new VcamRig({ position: cam.position, lookAt: { x: ahead.x, y: ahead.y, z: ahead.z }, fov: cam.fov })
        engine.frameHooks.add(frame)
        setPaired(true)
        rtc?.close()
        rtc = new VcamPublisher(engine.renderer.domElement, lanIp, (signal) => l.send({ type: 'rtc', payload: signal }))
        void rtc.start()
        l.send({ type: 'state', recording: !!l.take, fov: cam.fov, takeCount: takeCount() })
      } else if (m.type === 'peer-left') {
        stopRecording()
        endDrive()
      } else if (m.type === 'rtc') void rtc?.signal(m.payload)
      else if (!rig) return
      else if (m.type === 'pose') rig.handle(m as unknown as PhonePose)
      else if (m.type === 'fov') rig.setFov(Number(m.value))
      else if (m.type === 'recenter') rig.recenter()
      else if (m.type === 'hold') rig.hold(!!m.active)
      else if (m.type === 'record') (m.action === 'start' ? startRecording : stopRecording)()
    }
    const endDrive = () => {
      engine?.frameHooks.delete(frame)
      engine?.drive(null)
      rtc?.close()
      rtc = null
      l.rig = null
      setPaired(false)
    }
    setPhase('preparing')
    setPaired(false)
    setError('')
    void (async () => {
      if (typeof WebSocket === 'undefined') return setPhase('unsupported')
      if (!engine) return fail(t('d3v.sceneNotReady'))
      const res = await fetch('/comfyreel/vcam/info').catch(() => null)
      const next: Info | null = res?.ok ? await res.json() : null
      if (closed) return
      if (!next) return fail(t('d3v.startFailed'))
      setInfo(next)
      lanIp = next.ips[0] ?? ''
      setPhase('starting')
      const session = randomId(16)
      const token = randomId(24)
      setLink(phoneLink(phoneOrigin(next), session, token))
      const socket = new VcamSocket('desktop', session, token, { message, status: (s) => { if (s === 'open') setPhase('ready'); if (s === 'rejected') setPhase('error') } })
      l.socket = socket
      l.send = (m) => socket.send(m)
      socket.connect()
    })()
    return () => {
      closed = true
      stopRecording()
      endDrive()
      l.socket?.close()
      l.socket = null
      l.send = () => {}
    }
  }, [cameraId, disabled, attempt])

  const status = disabled ? t('d3v.disableFollow')
    : phase === 'unsupported' ? t('d3v.unsupported')
      : phase === 'preparing' ? t('d3v.preparing')
        : phase === 'starting' ? t('d3v.starting')
          : phase === 'error' ? error || t('d3v.startFailed')
            : paired ? t('d3v.paired') : t('d3v.waiting')
  return (
    <section className="d3v">
      <b>{t('d3v.title')}</b>
      <p>{status}</p>
      {!paired && !disabled && (
        <div className="d3v-qr">
          {phase === 'ready' && link ? <QRCodeSVG value={link} size={168} /> : <span>{status}</span>}
        </div>
      )}
      {!paired && phase === 'ready' && info && (
        <>
          {!info.phone_port && !info.lan && <div className="d3v-note">{t('d3v.listenHint', info.port)}</div>}
          {!info.phone_port && info.lan && !info.tls && !!info.phone_busy?.length && <div className="d3v-note">{t('d3v.portBusy', `${info.phone_busy[0]}–${info.phone_busy.at(-1)}`)}</div>}
          {!info.phone_port && info.lan && !info.tls && !info.phone_busy?.length && <div className="d3v-note">{t('d3v.httpsHint')}</div>}
          {(info.phone_port || info.tls) && <div className="d3v-note">{t('d3v.selfSigned')}</div>}
          <a className="d3v-link" href={link} target="_blank" rel="noreferrer">{link}</a>
        </>
      )}
      {recording && <div className="d3v-rec">{t('d3v.recording')}</div>}
      <div className="d3v-actions">
        <button className={recording ? 'is-recording' : ''} disabled={disabled || !paired} onClick={recording ? stopRecording : startRecording}>
          {t(recording ? 'd3v.stopRecord' : 'd3v.startRecord')}
        </button>
        <button onClick={() => setAttempt(attempt + 1)}>{t('d3v.retry')}</button>
      </div>
    </section>
  )
}
