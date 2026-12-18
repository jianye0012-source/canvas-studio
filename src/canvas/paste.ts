import type { XYPosition } from '@xyflow/react'
import { create } from 'zustand'

import { TEXT_LIMIT } from '../nodes/textDocs'
import { t } from '../platform/i18n'
import { uploadFile } from '../platform/gateway/api'
import { baseName, kindOfFile, type MediaKind, type Picked } from '../ui/files'
import { toast, toastError } from '../ui/Toast'
import { CLIP_MARK, pasteAt } from './commands'
import { BASE } from './layout'
import { freeNear, gridSpots } from './placement'
import { useReel } from './store'

export function placeFiles(list: Picked[], at: XYPosition) {
  const spots = gridSpots(at, list.length)
  list.forEach(({ url, kind, name }, i) => useReel.getState().addNode(kind, freeNear(spots[i], ...spots.cell), { outputs: [url], name }))
}

export const useUploads = create<Record<string, { src: string; kind: MediaKind }>>(() => ({}))

export async function placeUploads(files: File[], at: XYPosition) {
  const media = files.filter((f) => kindOfFile(f.type))
  const spots = gridSpots(at, media.length)
  await Promise.all(media.map(async (file, i) => {
    const kind = kindOfFile(file.type)!
    const id = useReel.getState().addNode(kind, freeNear(spots[i], ...spots.cell), { name: baseName(file) })
    const src = URL.createObjectURL(file)
    useUploads.setState({ [id]: { src, kind } })
    try {
      useReel.getState().patch(id, { outputs: [await uploadFile(file, file.name)] })
    } catch (e) {
      const { nodes, edges, setGraph } = useReel.getState()
      setGraph(nodes.filter((n) => n.id !== id), edges.filter((x) => x.source !== id && x.target !== id))
      toastError(e)
    } finally {
      useUploads.setState((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== id)), true)
      URL.revokeObjectURL(src)
    }
  }))
}

export function pasteText(text: string, centre: XYPosition) {
  useReel.getState().addNode('text', freeNear({ x: centre.x - BASE / 2, y: centre.y - BASE / 2 }, BASE, BASE), { text: text.slice(0, TEXT_LIMIT) })
}

export const pastesAsText = (text: string) => !!text.trim() && text !== CLIP_MARK

export async function pasteSystem(at: XYPosition, centre: XYPosition) {
  const items = await navigator.clipboard?.read?.().catch(() => null)
  const files: File[] = []
  let text = ''
  for (const item of items ?? []) {
    for (const type of item.types) {
      if (kindOfFile(type)) files.push(new File([await item.getType(type)], `pasted.${type.split('/')[1]}`, { type }))
      else if (type === 'text/plain') text = await (await item.getType(type)).text()
    }
  }
  if (files.length) return placeUploads(files, centre)
  if (pastesAsText(text)) return pasteText(text, centre)
  if (!pasteAt(at)) toast(t(items ? 'paste.empty' : 'paste.useShortcut'))
}
