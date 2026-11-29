import { useState } from 'react'

import { saveBlob } from '../../platform/download'
import { assetGroups, findAsset } from '../entityRefs'
import { canGenerate } from '../../generation/generate'
import { t } from '../../platform/i18n'
import { run } from '../../generation/jobs'
import { assetPrompt, type Asset, type Script } from '../script'
import { generateVoiceovers } from '../scriptBatch'
import { BatchShots, type BatchKind } from './BatchShots'
import { confirmRegenerate } from './confirm'
import { assetImage, blockers, blockerTip, stages } from '../stages'
import { useReel, type NodeOf } from '../../canvas/store'

const cell = (v: string | number) => {
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function toCsv(node: NodeOf<'script'>, script: Script): string {
  const nodes = useReel.getState().nodes
  const image = (a?: Asset) => {
    const src = a && assetImage(nodes, node.id, a.id)
    return src ? new URL(src, location.href).href : ''
  }
  const cast = script.shots.map((s) => s.characters.map((r) => findAsset(script, r)).filter((a): a is Asset => !!a))
  const most = Math.max(0, ...cast.map((c) => c.length))
  const slots = Array.from({ length: most }, (_, i) => i)
  const head = [
    t('sp.csv.number'), t('sp.csv.duration'), t('sp.csv.plot'),
    ...slots.flatMap((i) => [t('script.csv.character', i + 1), t('script.csv.characterDesc', i + 1), t('script.csv.characterImage', i + 1)]),
    t('p2.videoReference'), t('sp.csv.size'), t('sp.csv.lighting'), t('sp.csv.audio'), t('sp.csv.dialogue'), t('script.csv.imagePrompt'), t('script.csv.videoPrompt'),
  ]
  const rows = script.shots.map((s, i) => [
    s.number, s.duration, s.plot,
    ...slots.flatMap((j) => [cast[i][j]?.name ?? '', cast[i][j]?.description ?? '', image(cast[i][j])]),
    s.videoReference?.image ?? '', s.shotSize, s.lighting, s.audio, s.dialogue, s.imagePrompt, s.videoPrompt,
  ])
  const assets = assetGroups(script).flatMap(([kind, list]) => list.filter((a) => a.name).map((a) => [t(`sp.role.${kind}`), a.name, image(a), assetPrompt(kind, a, script.style)]))
  const table = [[t('sp.csv.type'), t('sp.csv.name'), t('sp.csv.image'), t('sp.csv.prompt')], ...assets]
  return [head, ...rows, [], ...table].map((r) => r.map(cell).join(',')).join('\n')
}

function download(node: NodeOf<'script'>) {
  saveBlob(new Blob(['﻿', toCsv(node, node.data.script!)], { type: 'text/csv;charset=utf-8;' }), `${node.data.name || t('sp.script')}.csv`)
}

export function ScriptTools({ node }: { node: NodeOf<'script'> }) {
  const nodes = useReel((s) => s.nodes)
  const [batch, setBatch] = useState<BatchKind | null>(null)
  const script = node.data.script
  const shotsBlocked = script ? blockers(script, node.id, nodes, false) : []
  const videosBlocked = script ? blockers(script, node.id, nodes, true) : []
  const allReady = !!script && stages(script, node.id, nodes).every((s) => s.done)
  return (
    <>
      <button className="cr-nt-btn" disabled={!canGenerate(node)} onClick={() => void confirmRegenerate(node).then((ok) => ok && run(node.id))}>{t('script.regenerate')}</button>
      <button className="cr-nt-btn" disabled={!script || shotsBlocked.length > 0} title={blockerTip(shotsBlocked)} onClick={() => setBatch('shots')}>{t('script.generateShots')}</button>
      <button className="cr-nt-btn" disabled={!script || videosBlocked.length > 0} title={blockerTip(videosBlocked)} onClick={() => setBatch('videos')}>{t('script.generateVideos')}</button>
      <button className="cr-nt-btn" disabled={!script?.shots.some((s) => s.dialogue.trim())} onClick={() => void generateVoiceovers(node)}>{t('script.generateVoiceovers')}</button>
      <button className="cr-nt-btn" disabled={!allReady} onClick={() => download(node)}>{t('script.download')}</button>
      {batch && <BatchShots node={node} kind={batch} onClose={() => setBatch(null)} />}
    </>
  )
}
