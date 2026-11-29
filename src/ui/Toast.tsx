import { create } from 'zustand'

import { isStaleBuild, markStale } from './stale'
import '../styles/canvas.css'
import '../styles/generation.css'

interface Action { label: string; run: () => void }

const useToast = create<{ text: string; error: boolean; action?: Action }>(() => ({ text: '', error: false }))

let timer = 0

export function toast(text: string, error = false, action?: Action) {
  clearTimeout(timer)
  useToast.setState({ text, error, action })
  timer = window.setTimeout(() => useToast.setState({ text: '', action: undefined }), action ? 4000 : 2400)
}

export const toastError = (e: unknown) => (isStaleBuild(e) ? markStale() : toast(e instanceof Error ? e.message : String(e), true))

export function attempt(work: Promise<unknown>) {
  work.catch(toastError)
}

export function Toast() {
  const { text, error, action } = useToast()
  if (!text) return null
  return (
    <div className={`cr-canvas-toast${error ? ' is-error' : ''}`} role="status">
      {text}
      {action && <button className="cr-toast-action" onClick={() => { useToast.setState({ text: '', action: undefined }); action.run() }}>{action.label}</button>}
    </div>
  )
}
