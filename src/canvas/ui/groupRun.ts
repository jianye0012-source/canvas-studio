import type { Edge } from '@xyflow/react'
import { create } from 'zustand'

import { canGenerate } from '../../generation/generate'
import { t } from '../../platform/i18n'
import { cancel, run } from '../../generation/jobs'
import { groupKind } from '../../script/scriptBatch'
import { nodeById, useReel, type ReelNode } from '../store'
import { ask } from '../../ui/ask'
import { toast } from '../../ui/Toast'
import { confirmRegenerate } from '../../script/ui/confirm'

export type RunMode = 'run' | 'shots' | 'videos'

export function runModeOf(group: ReelNode): RunMode {
  const kind = groupKind(group.data.scriptRef)
  return kind === 'shots' || kind === 'videos' ? kind : 'run'
}

const unfinished = (n: ReelNode) => !n.data.outputs.length || !!n.data.error

export const useGroupRun = create<Record<string, { done: number; total: number }>>(() => ({}))

/** Members in the order their links need: each layer only reads results of the layers before it. */
export function layersOf(list: ReelNode[], edges: Edge[]): ReelNode[][] {
  const ids = new Set(list.map((n) => n.id))
  const feeds = edges.filter((e) => ids.has(e.source) && ids.has(e.target))
  const layers: ReelNode[][] = []
  let left = list
  while (left.length) {
    const waiting = new Set(left.map((n) => n.id))
    const ready = left.filter((n) => !feeds.some((e) => e.target === n.id && waiting.has(e.source)))
    const layer = ready.length ? ready : left
    layers.push(layer)
    left = left.filter((n) => !layer.includes(n))
  }
  return layers
}

async function finish(id: string): Promise<boolean> {
  await run(id)
  if (nodeById(id)?.data.job) await new Promise<void>((resolve) => {
    const stop = useReel.subscribe((s) => {
      if (s.nodes.find((n) => n.id === id)?.data.job) return
      stop()
      resolve()
    })
  })
  const after = nodeById(id)
  return !!after && !after.data.error && after.data.outputs.length > 0
}

async function start(list: ReelNode[], group: string) {
  const picked: ReelNode[] = []
  for (const n of list) if (await confirmRegenerate(n)) picked.push(n)
  if (!picked.length) return
  const { edges } = useReel.getState()
  const failed = new Set<string>()
  let done = 0
  const report = () => useGroupRun.setState({ [group]: { done, total: picked.length } })
  report()
  for (const layer of layersOf(picked, edges)) {
    await Promise.all(layer.map(async (n) => {
      const blocked = edges.some((e) => e.target === n.id && failed.has(e.source))
      if (blocked || !(await finish(n.id))) failed.add(n.id)
      done += 1
      report()
    }))
  }
  useGroupRun.setState({ [group]: undefined } as unknown as Record<string, { done: number; total: number }>)
  const first = picked.find((n) => failed.has(n.id))
  toast(first ? t('groups.runFailed', nodeById(first.id)?.data.name ?? first.data.name, picked.length - failed.size, picked.length) : t('groups.runDone', picked.length), !!first)
}

export async function runGroup(mode: RunMode, members: ReelNode[], group: string) {
  const idle = members.filter((n) => !n.data.job && canGenerate(n))
  if (!idle.length) return
  if (mode === 'run') {
    const ok = await ask({ title: t('groups.run'), message: `${t('groups.runConfirm', idle.length)}\n${t('groups.runOnly')}`, confirm: t('groups.runStart') })
    if (ok) await start(idle, group)
    return
  }
  const pending = idle.filter(unfinished)
  const list = pending.length ? pending : idle
  const started = members.some((n) => n.data.outputs.length)
  const [title, message] = mode === 'shots'
    ? started ? [t('board.regenTitle'), t('board.regenPending')] : [t('board.genTitle'), t('board.genAll')]
    : [t('groups.regenVideos'), pending.length ? t('groups.regenVideosPending', pending.length) : t('groups.regenVideosAll')]
  if (!(await ask({ title, message, confirm: t('groups.genStart') }))) return
  await start(list, group)
}

export async function stopGroup(mode: RunMode, running: ReelNode[]) {
  const ok = mode === 'run' || await ask({ title: t('groups.stopTitle'), message: t('groups.stopCount', running.length), confirm: t('groups.stop'), danger: true })
  if (ok) running.forEach((n) => void cancel(n.id))
}
