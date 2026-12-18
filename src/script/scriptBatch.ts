import { absolute, groupNodes, size } from '../canvas/commands'
import { shortId } from '../platform/id'
import { t } from '../platform/i18n'
import { run } from '../generation/jobs'
import { sizeFor } from '../canvas/layout'
import { castVoice, loadVoices, useVoices } from '../library/library'
import { ANY_DURATION, cloneModel, modelsFor, ratioOf, textVoice } from '../generation/models'
import { defaultVideoResolution } from '../generation/defaults'
import { defaultSettings } from '../generation/settings'
import { assetGroups, refAssets } from './entityRefs'
import { rightOf } from '../canvas/placement'
import { assetNode, boundShot, COL, groupLabel, sameName, scriptOf, scriptRatio, shotKey, shotNode, spokenLines, type Asset, type Script, type Shot } from './script'
import { currentOutput, isMedia, upstream, useReel, type NodeOf, type ReelNode } from '../canvas/store'
import { lookNodesOf } from '../generation/styleNode'

export const REF_LIMIT = 9

const GROUP_GAP = 200
const GROUP_PAD = 40
const GROUP_TOP = 80

const roleOf = (script: Script, a: Asset) => assetGroups(script).find(([, list]) => list.includes(a))![0]

type Field = 'imagePrompt' | 'videoPrompt'

function anchored(script: Script, shot: Shot, field: Field, refs: Asset[]): string {
  const text = shot[field] || shot.plot
  const named = refs.filter((a) => a.name.trim())
  if (!named.length) return text
  const lines = named.map((a) => t('sp.anchorLine', t(`sp.role.${roleOf(script, a)}`), a.name.trim(), `@${a.name.trim()}`))
  return `${t('sp.anchorTitle')}\n${lines.join('\n')}\n${t('sp.anchorSheets')}\n\n${text}`
}

function shotRefs(node: NodeOf<'script'>, shot: Shot, field: Field = 'imagePrompt'): { asset: Asset; node: ReelNode }[] {
  return refAssets(node.data.script!, shot, field).flatMap((asset) => {
    const bound = assetNode(node.id, asset.id)
    return bound ? [{ asset, node: bound }] : []
  })
}

export const readyRefs = (node: NodeOf<'script'>, shot: Shot, field: Field = 'imagePrompt') => shotRefs(node, shot, field).filter((r) => currentOutput(r.node))

export const shotPrompt = (node: NodeOf<'script'>, shot: Shot) => anchored(node.data.script!, shot, 'imagePrompt', shotRefs(node, shot).map((r) => r.asset))

export function shotFrame(node: NodeOf<'script'>, shot: Shot): ReelNode | undefined {
  const frame = shotNode(useReel.getState().nodes, node.id, shot)
  return frame && (currentOutput(frame) || frame.data.job) ? frame : undefined
}

export const clipPrompt = (node: NodeOf<'script'>, shot: Shot) => shotFrame(node, shot)
  ? shot.videoPrompt || shot.plot
  : anchored(node.data.script!, shot, 'videoPrompt', shotRefs(node, shot, 'videoPrompt').slice(0, REF_LIMIT).map((r) => r.asset))

const GROUP_KIND = /:(shots|videos|assets)(@\w+)?$/

export const groupKind = (ref = '') => GROUP_KIND.exec(ref)?.[1] as 'shots' | 'videos' | 'assets' | undefined

const batchRef = (scriptId: string, kind: 'shots' | 'videos') => `${scriptId}:${kind}@${shortId()}`

function groupSpot(node: ReelNode): number {
  const { nodes } = useReel.getState()
  const [w] = size(node)
  const owned = nodes.filter((n) => !n.parentId && n.id !== node.id && n.data.scriptRef?.startsWith(`${node.id}:`) && n.position.x >= node.position.x + w / 2)
  return Math.max(node.position.x + w, ...owned.map((n) => n.position.x + size(n)[0])) + GROUP_GAP + GROUP_PAD
}

export function generateShots(node: NodeOf<'script'>, keys: string[]): string[] {
  const script = node.data.script
  if (!script) return []
  const { addNode, link } = useReel.getState()
  const ratio = scriptRatio(script)
  const [, h] = sizeFor(ratioOf(ratio))
  const x = groupSpot(node)
  const y0 = node.position.y + GROUP_TOP
  const looks = lookNodesOf(node.id)
  const ids = script.shots.filter((s) => keys.includes(shotKey(s))).map((shot, i) => {
    const refs = shotRefs(node, shot)
    const id = addNode('image', { x, y: y0 + i * (h + COL) }, {
      name: t('sp.shotName', shot.number),
      prompt: shotPrompt(node, shot),
      scriptRef: `${node.id}:shot${shotKey(shot)}`,
      settings: { ratio, quality: 'standard', resolution: '1K', count: 1, duration: shot.duration },
    })
    refs.forEach((r) => link(r.node.id, id))
    for (const look of looks) link(look.id, id)
    return id
  })
  if (ids.length) groupNodes(ids, t('script.shotGroup', groupLabel(node)), batchRef(node.id, 'shots'))
  return ids
}

export function videoRange(): [number, number] {
  return modelsFor('video')[0]?.durations ?? ANY_DURATION
}

export function generateShotVideos(node: NodeOf<'script'>, keys: string[], durations: Record<string, number> = {}): string[] {
  const script = node.data.script
  if (!script) return []
  const { addNode, link } = useReel.getState()
  const ratio = scriptRatio(script)
  const [w, h] = sizeFor(ratioOf(ratio))
  const [min, max] = videoRange()
  const shots = script.shots.filter((s) => keys.includes(shotKey(s)))
  const looks = lookNodesOf(node.id)
  const cols = Math.ceil(Math.sqrt(Math.max(shots.length, 1)))
  const x0 = groupSpot(node)
  const y0 = node.position.y + GROUP_TOP
  const ids = shots.map((shot, i) => {
    const frame = shotFrame(node, shot)
    const refs = frame ? [] : shotRefs(node, shot, 'videoPrompt').slice(0, REF_LIMIT)
    const duration = Math.min(max, Math.max(min, durations[shotKey(shot)] ?? shot.duration))
    const id = addNode('video', { x: x0 + (i % cols) * (w + COL), y: y0 + Math.floor(i / cols) * (h + COL) }, {
      name: t('sp.videoName', shot.number),
      prompt: clipPrompt(node, shot),
      scriptRef: `${node.id}:video${shotKey(shot)}`,
      settings: { ratio, quality: 'fast', resolution: defaultVideoResolution(), count: 1, duration, mode: frame ? 'image' : refs.length ? 'reference' : 'text' },
    })
    if (frame) link(frame.id, id)
    refs.forEach((r) => link(r.node.id, id))
    for (const look of looks) link(look.id, id)
    return id
  })
  if (ids.length) groupNodes(ids, t('script.videoGroup', groupLabel(node)), batchRef(node.id, 'videos'))
  return ids
}

export function whenIdle(ids: string[]): Promise<void> {
  const busy = () => useReel.getState().nodes.some((n) => ids.includes(n.id) && n.data.job)
  if (!busy()) return Promise.resolve()
  return new Promise((resolve) => {
    const unsub = useReel.subscribe(() => {
      if (busy()) return
      unsub()
      resolve()
    })
  })
}

export function startAfterAssets(scriptId: string, ids: string[]): string[] {
  const script = scriptOf(scriptId)
  const assets = script ? assetGroups(script).flatMap(([, list]) => list).map((a) => assetNode(scriptId, a.id)?.id).filter((id): id is string => !!id) : []
  const frames = ids.flatMap((id) => upstream(id)).filter((n) => boundShot(n.data.scriptRef)?.kind === 'shot').map((n) => n.id)
  void whenIdle([...assets, ...frames]).then(() => ids.forEach((id) => void run(id)))
  return ids
}

export async function generateVoiceovers(node: NodeOf<'script'>): Promise<string[]> {
  const script = node.data.script
  if (!script) return []
  await loadVoices()
  const { voices } = useVoices.getState()
  const { addNode, link, nodes } = useReel.getState()
  const ids: string[] = []
  for (const shot of script.shots) {
    if (nodes.some((n) => { const b = boundShot(n.data.scriptRef); return b?.script === node.id && b.kind === 'voice' && b.key === shotKey(shot) })) continue
    const anchor = shotNode(nodes, node.id, shot, 'video') ?? shotNode(nodes, node.id, shot) ?? node
    spokenLines(shot.dialogue).forEach(({ speaker, text }, i) => {
      const who = script.characters.find((c) => sameName(c.name, speaker))
      const bound = who && assetNode(node.id, who.id)
      const cast = castVoice(who ?? {}, isMedia(bound) ? bound.data.subject : undefined, voices)
      const settings = { ...defaultSettings('audio'), voice: cast.voice || textVoice(text), ...(cast.voiceRef && { voiceRef: cast.voiceRef }), ...cast.tone }
      const id = addNode('audio', rightOf({ ...anchor, position: absolute(anchor, nodes) }), {
        name: t('script.voiceName', shot.number),
        prompt: text,
        model: cast.voiceRef ? cloneModel() : '@speech',
        settings,
        scriptRef: `${node.id}:voice${shotKey(shot)}#${i}`,
      })
      link(node.id, id)
      ids.push(id)
    })
  }
  ids.forEach((id) => void run(id))
  return ids
}