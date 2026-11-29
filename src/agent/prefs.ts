import { create } from 'zustand'

import { useBot } from './bot'
import { t } from '../platform/i18n'

const KEY = 'comfyreel.director'

export interface DirectorPrefs {
  runMode: 'auto' | 'ask'
  notify: boolean
  sound: boolean
  showHot: boolean
  notifyTip: boolean
  docked: boolean
  w: number
  h: number
  r: number
  b: number
  role: string | null
  autonomy: Autonomy
}

export type Autonomy = 'low' | 'balanced' | 'high'

const BASE: DirectorPrefs = { runMode: 'ask', notify: false, sound: true, showHot: true, notifyTip: true, docked: false, w: 400, h: 640, r: 12, b: 12, role: null, autonomy: 'balanced' }

function load(): DirectorPrefs {
  try { return { ...BASE, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return BASE }
}

export const usePrefs = create<DirectorPrefs>(load)

export function setPrefs(patch: Partial<DirectorPrefs>) {
  usePrefs.setState(patch)
  try { localStorage.setItem(KEY, JSON.stringify(usePrefs.getState())) } catch { }
}

export const notifySupported = () => typeof Notification !== 'undefined'

function chime() {
  const audio = new AudioContext()
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.frequency.setValueAtTime(880, audio.currentTime)
  osc.frequency.setValueAtTime(1320, audio.currentTime + 0.12)
  gain.gain.setValueAtTime(0.15, audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(audio.currentTime + 0.4)
  osc.onended = () => void audio.close()
}

export function startPrefs() {
  useBot.setState({ newRunMode: usePrefs.getState().runMode })
  return useBot.subscribe((state, prev) => {
    const done = state.chats.filter((c) => !c.busy && prev.chats.find((p) => p.id === c.id)?.busy)
    if (!done.length) return
    const { notify, sound } = usePrefs.getState()
    if (notify && notifySupported() && Notification.permission === 'granted' && document.hidden) {
      for (const c of done) new Notification(t('director.notifyTitle'), { body: c.failed ? t('pask.notifyFailed') : c.title || t('director.notifyBody') })
    }
    if (sound) chime()
  })
}
