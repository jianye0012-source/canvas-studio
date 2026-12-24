import type { DragEvent } from 'react'
import { create } from 'zustand'

export const REF_MIME = 'application/x-comfyreel-ref'
export const ASSET_MIME = 'application/x-comfyreel-asset'
export const ASSET_FOLDER_MIME = 'application/x-comfyreel-asset-folder'

export const useRefDrag = create<{ source: string | null }>(() => ({ source: null }))

function dragRef(e: DragEvent, id: string) {
  e.stopPropagation()
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData(REF_MIME, id)
  useRefDrag.setState({ source: id })
}

export const endRef = () => useRefDrag.setState({ source: null })

export const refDragProps = (id: string) => ({ draggable: true, onDragStart: (e: DragEvent) => dragRef(e, id), onDragEnd: endRef })

export function dragAsset(e: DragEvent, mime: string, id: string, name: string) {
  e.dataTransfer.effectAllowed = 'copyMove'
  e.dataTransfer.setData(mime, id)
  e.dataTransfer.setData('text/plain', name)
}
