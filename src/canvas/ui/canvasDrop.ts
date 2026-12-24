import { useReactFlow, type XYPosition } from '@xyflow/react'
import type { DragEvent } from 'react'

import { applyTemplate, PRESET_MIME, useTemplates } from '../../generation/templates'
import { droppedAssets, useToCanvas } from '../../library/ui/assetActions'
import { recordUploads } from '../../library/uploads'
import { isDocument, placeDocuments } from '../../nodes/textDocs'
import { kindOfFile, uploadAll } from '../../ui/files'
import { attempt } from '../../ui/Toast'
import { fillWith } from '../fill'
import { placeUploads } from '../paste'
import { ASSET_FOLDER_MIME, ASSET_MIME } from '../refDrag'
import { isEdit, nodeById, type ReelNode } from '../store'

export function useCanvasDrop(hand: boolean) {
  const rf = useReactFlow()
  const toCanvas = useToCanvas()

  const emptyMediaAt = (at: XYPosition) => rf.getIntersectingNodes({ x: at.x, y: at.y, width: 1, height: 1 })
    .map((n) => nodeById(n.id))
    .find((n): n is ReelNode => !!n && (n.type === 'image' || n.type === 'video' || n.type === 'audio') && !n.data.outputs.length && !n.data.job && !n.data.op && !isEdit(n))

  return (e: DragEvent) => {
    e.preventDefault()
    if (hand || (e.target as HTMLElement).closest('[data-asset-panel]')) return
    const at = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const preset = useTemplates.getState().list.find((tpl) => tpl.id === e.dataTransfer.getData(PRESET_MIME))
    if (preset) return void applyTemplate(preset, at)
    if (e.dataTransfer.types.includes(ASSET_MIME) || e.dataTransfer.types.includes(ASSET_FOLDER_MIME)) {
      const { assets, folder } = droppedAssets(e.dataTransfer)
      return toCanvas(assets, { at, group: folder?.name })
    }
    const files = [...e.dataTransfer.files]
    if (files.some(isDocument)) attempt(placeDocuments(files, at))
    // one file dropped on an empty picture, video or audio node of its kind fills that node
    const target = emptyMediaAt(at)
    const media = files.filter((f) => !isDocument(f))
    if (target && media.length === 1 && kindOfFile(media[0].type) === target.type) attempt(uploadAll(media).then(recordUploads).then(([picked]) => fillWith(target.id, picked)))
    else void placeUploads(media, at)
  }
}
