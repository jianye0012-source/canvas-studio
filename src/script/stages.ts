import { promptState } from './compose'
import { assetGroups } from './entityRefs'
import { t } from '../platform/i18n'
import { assetRef, renameBound, scriptOf, shotKey, type Script, type Shot } from './script'
import { currentOutput, useReel, type ReelNode } from '../canvas/store'

export interface Stage { title: string; hint: string; ready: number; total: number; done: boolean }

export function updateScript(id: string, fn: (s: Script) => Script) {
  const script = scriptOf(id)
  if (script) useReel.getState().patch(id, { script: fn(script) })
}

export function setShots(id: string, shots: Shot[]) {
  const before = scriptOf(id)?.shots ?? []
  const after = shots.map((x, i) => ({ ...x, id: shotKey(x), number: i + 1 }))
  updateScript(id, (s) => ({ ...s, shots: after }))
  renameBound(id, before, after)
}

export const editShot = (id: string, key: string, part: Partial<Shot>) => updateScript(id, (s) => ({ ...s, shots: s.shots.map((x) => (shotKey(x) === key ? { ...x, ...part } : x)) }))

export const assetImageNode = (nodes: ReelNode[], scriptId: string, assetId: string) => nodes.find((n) => n.data.scriptRef === assetRef(scriptId, assetId))

export function assetImage(nodes: ReelNode[], scriptId: string, assetId: string): string | null {
  const n = assetImageNode(nodes, scriptId, assetId)
  return n ? currentOutput(n) : null
}

export function stages(script: Script, scriptId: string, nodes: ReelNode[]): Stage[] {
  const shots = script.shots.length
  const pending = script.shots.filter((s) => !s.plot.trim()).length
  const assets = assetGroups(script).flatMap(([, list]) => list)
  const images = assets.filter((a) => assetImage(nodes, scriptId, a.id)).length
  const composed = script.shots.filter((s) => promptState(s) === 'ready').length
  const missing = assets.length - images
  return [
    {
      title: t('shots.stage.shots'),
      hint: !shots ? t('shots.noShots') : pending ? t('shots.pending', shots) : t('shots.ready', shots),
      ready: shots - pending,
      total: shots,
      done: shots > 0 && !pending,
    },
    {
      title: t('shots.stage.assets'),
      hint: !assets.length ? t('shots.noAssets') : t('shots.assetsReady', images, assets.length) + (missing ? t('shots.assetsMissing', missing) : ''),
      ready: images,
      total: assets.length,
      done: assets.length > 0 && !missing,
    },
    { title: t('shots.stage.prompts'), hint: t('shots.promptsReady', composed, shots), ready: composed, total: shots, done: shots > 0 && composed === shots },
  ]
}

const promptsUsable = (script: Script) => script.shots.length > 0 && script.shots.every((s) => promptState(s) !== 'empty')

export function blockers(script: Script, scriptId: string, nodes: ReelNode[], video: boolean): string[] {
  const [shots, assets] = stages(script, scriptId, nodes)
  return [
    !shots.done && t('shots.batch.step.shots'),
    !assets.done && t('shots.batch.step.assets'),
    !promptsUsable(script) && t('sp.step.prompts'),
    video && !script.shots.length && t('sp.step.keepShot'),
  ].filter((s): s is string => !!s)
}

export const blockerTip = (list: string[]) => (list.length ? `${t('shots.batch.before')}\n${list.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '')
