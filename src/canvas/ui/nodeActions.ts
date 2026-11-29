import { size } from '../commands'
import { t } from '../../platform/i18n'
import { edgeId, isKind, newNodeId, useReel, withData, type ReelNode } from '../store'
import { ask } from '../../ui/ask'
import { confirmNodeDelete } from '../../opening/ui/confirm'
import { hasOpening } from '../../opening/store'
import { toast } from '../../ui/Toast'

const GAP = 100

const undoKeys = () => (/Mac/.test(navigator.platform) ? '⌘Z' : 'Ctrl+Z')

let confirmed = false

export async function confirmKeyDelete(nodes: ReelNode[]) {
  if (confirmed) {
    confirmed = false
    return true
  }
  if (nodes.some((n) => n.type === 'script')) return ask({
    title: t('parity.deleteScriptTitle'),
    message: t('parity.deleteScriptMessage', undoKeys()),
    confirm: t('parity.deleteConfirm'),
    danger: true,
  })
  return confirmNodeDelete({ nodes })
}

const hasContent = (n: ReelNode) => n.data.outputs.some((u) => !!u.trim()) || (n.type === 'text' && !!n.data.text.trim())

export async function deleteFromMenu(node: ReelNode, remove: (nodes: ReelNode[]) => Promise<unknown>) {
  if (node.type === 'script') {
    if (!(await ask({ title: t('parity.deleteScriptTitle'), message: t('parity.deleteScriptMessage', undoKeys()), confirm: t('parity.deleteConfirm'), danger: true }))) return
  } else if (isKind(node, 'video') && hasOpening(node.data.opening)) {
    if (!(await confirmNodeDelete({ nodes: [node] }))) return
  } else if (hasContent(node)) {
    if (!(await ask({ title: t('parity.deleteContentTitle'), message: t('parity.deleteContentMessage', undoKeys()), confirm: t('parity.deleteConfirm'), danger: true }))) return
  } else if (!(await confirmNodeDelete({ nodes: [node] }))) return
  confirmed = true
  await remove([node])
  confirmed = false
}

export function expandOutputs(node: ReelNode) {
  const { nodes, edges, setGraph } = useReel.getState()
  const [first, ...rest] = node.data.outputs
  if (!rest.length) return
  const [w, h] = size(node)
  const own = edges.filter((e) => e.source === node.id || e.target === node.id)
  const copies = rest.map((url, i) => {
    const k = i + 1
    const position = { x: node.position.x + (k % 2) * (w + GAP), y: node.position.y + Math.floor(k / 2) * (h + GAP) }
    return withData({ ...node, id: newNodeId(node.type!), position, selected: false, measured: undefined }, { outputs: [url], current: 0, job: null, error: '' })
  })
  const links = copies.flatMap((c) => own.map((e) => {
    const source = e.source === node.id ? c.id : e.source
    const target = e.target === node.id ? c.id : e.target
    return { ...e, id: edgeId(source, target), source, target, selected: false }
  }))
  setGraph([...nodes.map((n) => (n.id === node.id ? withData(n, { outputs: [first], current: 0 }) : n)), ...copies], [...edges, ...links])
}

export const keepFirstOutput = (node: ReelNode) => useReel.getState().patch(node.id, { outputs: node.data.outputs.slice(0, 1), current: 0 })

export function copyText(text: string, done: string) {
  navigator.clipboard.writeText(text).then(() => toast(t(done)), () => toast(t('parity.copyFailed'), true))
}
