import { useEffect } from 'react'
import { createPortal } from 'react-dom'

import { IconClose } from './icons'

export function Lightbox({ src, kind, onClose }: { src: string; kind: 'image' | 'video'; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  return createPortal(
    <div className="cr-lightbox" onClick={onClose}>
      {kind === 'video' ? <video src={src} controls autoPlay loop onClick={(e) => e.stopPropagation()} /> : <img src={src} onClick={(e) => e.stopPropagation()} />}
      <button className="cr-lightbox-close" onClick={onClose}><IconClose size={22} /></button>
    </div>,
    document.body,
  )
}
