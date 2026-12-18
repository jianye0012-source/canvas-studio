import type { Edge } from '@xyflow/react'
import { Fragment, type ReactNode } from 'react'

import type { Kind } from '../../generation/models'
import { run } from '../../generation/jobs'
import { t } from '../../platform/i18n'
import { attempt, toast } from '../../ui/Toast'
import { boardSelection, concatGroup, groupClips, mergeGroups, moveInGroup, placeInGroup, selectedGroups } from '../groupOps'
import { downloadable, downloadAll, generateFrom, loose, savable, saveToLibrary } from '../selectionOps'
import { useReel, type ReelNode } from '../store'

export type Item = (label: string, act: () => void, keys?: string, title?: string, disabled?: boolean) => ReactNode

const FROM: Kind[] = ['text', 'image', 'video', 'audio']

export async function saveSelection(nodes: ReelNode[]) {
  const count = await saveToLibrary(nodes)
  toast(t('selectionOps.saved', count))
}

export function mergeSelected() {
  if (boardSelection()) return
  if (!mergeGroups()) toast(t(selectedGroups().length ? 'groupOps.mergeNeedsTwo' : 'groupOps.boardTip'), true)
  else toast(t('groupOps.merged'))
}

export async function joinGroup(id: string) {
  const edit = await concatGroup(id)
  if (!edit) return toast(t('groupOps.noClips'), true)
  toast(t('groupOps.joining'))
  void run(edit)
}

export function SelectionItems({ picked, item }: { picked: ReelNode[]; item: Item }) {
  const items = loose(picked)
  return (
    <>
      {FROM.map((kind) => <Fragment key={kind}>{item(t('selectionOps.generate', t(`node.${kind}`)), () => generateFrom(kind, items), undefined, undefined, !items.length)}</Fragment>)}
      <div className="cr-menu-sep" />
      {item(t('selectionOps.save'), () => attempt(saveSelection(picked)), undefined, savable(picked).length ? undefined : t('selectionOps.nothingToSave'))}
      {item(t('selectionOps.download', downloadable(picked).length), () => downloadAll(picked), undefined, undefined, !downloadable(picked).length)}
      {selectedGroups().length > 1 && item(t('groupOps.merge'), mergeSelected, 'Ctrl Alt G')}
    </>
  )
}

export function GroupItems({ node, item }: { node: ReelNode; item: Item }) {
  const clips = groupClips(useReel.getState().nodes, node.id).length
  return (
    <>
      {item(t('groupOps.join', clips), () => attempt(joinGroup(node.id)), undefined, clips ? undefined : t('groupOps.noClips'))}
      {selectedGroups().length > 1 && item(t('groupOps.merge'), mergeSelected, 'Ctrl Alt G')}
    </>
  )
}

export function OrderItems({ node, item }: { node: ReelNode; item: Item }) {
  const place = placeInGroup(node.id)
  if (!place || place.count < 2) return null
  return (
    <>
      {item(t('groupOps.earlier'), () => moveInGroup(node.id, -1), undefined, undefined, place.index === 0)}
      {item(t('groupOps.later'), () => moveInGroup(node.id, 1), undefined, undefined, place.index === place.count - 1)}
    </>
  )
}

const selectOnly = (ids: string[]) => {
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => ({ ...n, selected: ids.includes(n.id) })), edges.map((e) => ({ ...e, selected: false })))
}

export function EdgeItems({ edge, item }: { edge: Edge; item: Item }) {
  const remove = () => {
    const { nodes, edges, setGraph } = useReel.getState()
    setGraph(nodes, edges.filter((e) => e.id !== edge.id))
  }
  return (
    <>
      {item(t('edgeMenu.delete'), remove, 'Delete')}
      <div className="cr-menu-sep" />
      {item(t('edgeMenu.source'), () => selectOnly([edge.source]))}
      {item(t('edgeMenu.target'), () => selectOnly([edge.target]))}
      {item(t('edgeMenu.both'), () => selectOnly([edge.source, edge.target]))}
    </>
  )
}
