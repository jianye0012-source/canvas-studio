import type { DragEvent } from 'react'
import { create } from 'zustand'

export const REF_MIME = 'application/x-comfyreel-ref'
export const SUBJECT_MIME = 'application/x-comfyreel-subject'
export const FOLDER_MIME = 'application/x-comfyreel-folder'

export const useRefDrag = create<{ source: string | null }>(() => ({ source: null }))

function dragRef(e: DragEvent, id: string) {
  e.stopPropagation()
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData(REF_MIME, id)
  useRefDrag.setState({ source: id })
}

export const endRef = () => useRefDrag.setState({ source: null })

export const refDragProps = (id: string) => ({ draggable: true, onDragStart: (e: DragEvent) => dragRef(e, id), onDragEnd: endRef })

export function dragSubject(e: DragEvent, id: string, name: string) {
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData(SUBJECT_MIME, id)
  e.dataTransfer.setData('text/plain', name)
}
