import { useEffect, useRef, useState } from 'react'

export type MicError = 'unsupported' | 'denied' | 'missing'

interface Take { recorder: MediaRecorder; chunks: Blob[]; started: number; keep: boolean }

export function useMic(onStop: (blob: Blob, ms: number) => void, audio: MediaTrackConstraints | boolean = true) {
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const take = useRef<Take | null>(null)
  const done = useRef(onStop)
  done.current = onStop
  useEffect(() => {
    if (!recording) return
    const timer = setInterval(() => setElapsed(Date.now() - (take.current?.started ?? Date.now())), 100)
    return () => clearInterval(timer)
  }, [recording])
  useEffect(() => () => stop(false), [])
  const start = async (): Promise<MicError | null> => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return 'unsupported'
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio })
    } catch (e) {
      return e instanceof DOMException && e.name === 'NotFoundError' ? 'missing' : 'denied'
    }
    const context = new AudioContext()
    const meter = context.createAnalyser()
    meter.fftSize = 256
    context.createMediaStreamSource(stream).connect(meter)
    const recorder = new MediaRecorder(stream)
    const state: Take = { recorder, chunks: [], started: Date.now(), keep: false }
    recorder.ondataavailable = (e) => state.chunks.push(e.data)
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop())
      void context.close()
      take.current = null
      setRecording(false)
      setAnalyser(null)
      if (state.keep) done.current(new Blob(state.chunks, { type: recorder.mimeType }), Date.now() - state.started)
    }
    take.current = state
    recorder.start()
    setElapsed(0)
    setAnalyser(meter)
    setRecording(true)
    return null
  }
  function stop(keep: boolean) {
    if (!take.current) return
    take.current.keep = keep
    take.current.recorder.stop()
  }
  return { recording, elapsed, analyser, start, stop }
}
