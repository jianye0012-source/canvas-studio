import { create } from 'zustand'

const STALE = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i

/** Set once a lazy part of the app fails to load because the files on the server were rebuilt since this page loaded. */
export const useStale = create<{ stale: boolean }>(() => ({ stale: false }))

export const isStaleBuild = (e: unknown) => STALE.test(e instanceof Error ? e.message : String(e))

export const markStale = () => { if (!useStale.getState().stale) useStale.setState({ stale: true }) }

/** Catches failed lazy imports anywhere in the app and turns them into the "new version" notice. */
export function watchStaleBuild() {
  addEventListener('vite:preloadError', markStale)
  addEventListener('unhandledrejection', (e) => {
    if (!isStaleBuild(e.reason)) return
    markStale()
    e.preventDefault()
  })
}
