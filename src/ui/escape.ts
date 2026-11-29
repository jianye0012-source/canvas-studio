import { useEffect, useRef } from 'react'

const layers: { current: () => void }[] = []

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || document.querySelector('.cr-popover')) return
  layers[layers.length - 1]?.current()
}

/** Escape closes the topmost open layer; `on` is false while a dialog that stays mounted is closed. */
export function useEscape(close: () => void, on = true) {
  const ref = useRef(close)
  ref.current = close
  useEffect(() => {
    if (!on) return
    if (!layers.length) document.addEventListener('keydown', onKey)
    layers.push(ref)
    return () => {
      layers.splice(layers.indexOf(ref), 1)
      if (!layers.length) document.removeEventListener('keydown', onKey)
    }
  }, [on])
}
