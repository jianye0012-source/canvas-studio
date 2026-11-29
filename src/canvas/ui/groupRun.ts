import { canGenerate } from '../../generation/generate'
import { t } from '../../platform/i18n'
import { cancel, run } from '../../generation/jobs'
import { groupKind } from '../../script/scriptBatch'
import type { ReelNode } from '../store'
import { ask } from '../../ui/ask'
import { toast } from '../../ui/Toast'
import { confirmRegenerate } from '../../script/ui/confirm'

export type RunMode = 'run' | 'shots' | 'videos'

export function runModeOf(group: ReelNode): RunMode {
  const kind = groupKind(group.data.scriptRef)
  return kind === 'shots' || kind === 'videos' ? kind : 'run'
}

const unfinished = (n: ReelNode) => !n.data.outputs.length || !!n.data.error

async function start(list: ReelNode[]) {
  for (const n of list) if (await confirmRegenerate(n)) void run(n.id)
}

export async function runGroup(mode: RunMode, members: ReelNode[]) {
  const idle = members.filter((n) => !n.data.job && canGenerate(n))
  if (!idle.length) return
  if (mode === 'run') {
    const ok = await ask({ title: t('groups.run'), message: `${t('groups.runConfirm', idle.length)}\n${t('groups.runOnly')}`, confirm: t('groups.runStart') })
    if (ok) await start(idle)
    return
  }
  const pending = idle.filter(unfinished)
  const list = pending.length ? pending : idle
  const started = members.some((n) => n.data.outputs.length)
  const [title, message] = mode === 'shots'
    ? started ? [t('board.regenTitle'), t('board.regenPending')] : [t('board.genTitle'), t('board.genAll')]
    : [t('groups.regenVideos'), pending.length ? t('groups.regenVideosPending', pending.length) : t('groups.regenVideosAll')]
  if (!(await ask({ title, message, confirm: t('groups.genStart') }))) return
  await start(list)
  const kind = mode === 'shots' ? 'board' : 'groups.videos'
  toast(t(`${kind}.${pending.length ? 'regenPendingDone' : 'regenAllDone'}`, list.length))
}

export async function stopGroup(running: ReelNode[]) {
  const ok = await ask({ title: t('groups.stopTitle'), message: t('groups.stopCount', running.length), confirm: t('groups.stop'), danger: true })
  if (ok) running.forEach((n) => void cancel(n.id))
}
