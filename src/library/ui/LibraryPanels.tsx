import { useEffect, useState } from 'react'

import { lang, t } from '../../platform/i18n'
import { BASE } from '../../canvas/layout'
import { addSubject, deleteVersion, listVersions, loadVersion, saveVersion, subjectLink, type Slot, type Subject, type SubjectKind, type VersionEntry } from '../library'
import type { Kind } from '../../generation/models'
import { freeSpot } from '../../canvas/placement'
import { currentOutput, persisted, useReel } from '../../canvas/store'
import { placeCharacter } from '../characterGroup'
import { markUsed } from '../recent'
import { IconClose } from '../../ui/icons'

const GAP = 40

export function insertSubject(s: Subject, center: { x: number; y: number }, state?: string | null, pending?: Slot[]) {
  const { addNode, link, nodes } = useReel.getState()
  const target = nodes.find((n) => n.selected && n.type !== 'group')
  void markUsed([s.id])
  if (s.kind === 'character' && !s.video) return void placeCharacter(s, center, target?.id, state, pending)
  const media: [Kind, string][] = [[s.video ? 'video' : 'image', s.video ?? s.image], ...(s.angles ?? []).map((a): [Kind, string] => ['image', a])]
  const height = media.length * (BASE + GAP) - GAP
  const at = target ? freeSpot({ x: target.position.x - BASE - 120, y: target.position.y }, BASE, height) : freeSpot({ x: center.x - BASE / 2, y: center.y - BASE / 2 }, BASE, height)
  media.forEach(([kind, src], i) => {
    const id = addNode(kind, { x: at.x, y: at.y + i * (BASE + GAP) }, { outputs: [src], name: i ? `${s.name} ${i + 1}` : s.name, prompt: s.description, ...(!i && { subject: subjectLink(s) }) })
    if (target) link(id, target.id)
  })
}

export function SaveSubject({ onDone }: { onDone: () => void }) {
  const nodes = useReel((s) => s.nodes)
  const source = nodes.find((n) => n.selected && n.type === 'image' && currentOutput(n))
  const [name, setName] = useState('')
  const [kind, setKind] = useState<SubjectKind>('character')
  const [description, setDescription] = useState('')
  if (!source) return <div className="cr-side-empty">{t('library.selectImage')}</div>
  const save = async () => {
    await addSubject({ name: name.trim() || source.data.name, kind, description: description.trim() || source.data.prompt, image: currentOutput(source)! })
    onDone()
  }
  return (
    <div className="cr-lib-form">
      <img src={currentOutput(source)!} />
      <input className="cr-side-search" placeholder={t('library.name')} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="cr-side-tabs">
        {(['character', 'scene', 'prop'] as const).map((k) => (
          <button key={k} className={k === kind ? 'is-active' : ''} onClick={() => setKind(k)}>{t(`library.kind.${k}`)}</button>
        ))}
      </div>
      <textarea className="cr-side-search cr-lib-desc" placeholder={t('library.description')} value={description} onChange={(e) => setDescription(e.target.value)} />
      <button className="cr-nt-apply" onClick={() => void save()}>{t('library.save')}</button>
    </div>
  )
}

export function VersionsPanel() {
  const project = useReel((s) => s.id)
  const [versions, setVersions] = useState<VersionEntry[]>([])
  const [label, setLabel] = useState('')
  const refresh = () => void listVersions(project).then(setVersions)
  useEffect(refresh, [project])
  const save = async () => {
    await saveVersion(project, persisted(), label.trim())
    setLabel('')
    refresh()
  }
  const restore = async (v: VersionEntry) => {
    const data = await loadVersion(project, v.id)
    if (!data) return
    await saveVersion(project, persisted(), t('versions.beforeRestore'))
    const { setGraph, setName } = useReel.getState()
    setGraph(data.nodes.map((n) => ({ ...n, selected: false })), data.edges)
    setName(data.name)
    refresh()
  }
  const when = (ms: number) => new Date(ms).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  return (
    <>
      <div className="cr-versions-save">
        <input className="cr-side-search" placeholder={t('versions.label')} value={label} onChange={(e) => setLabel(e.target.value)} />
        <button className="cr-nt-apply" onClick={() => void save()}>{t('versions.save')}</button>
      </div>
      {versions.length === 0 && <div className="cr-side-empty">{t('versions.empty')}</div>}
      <div className="cr-side-list">
        {versions.map((v) => (
          <div key={v.id} className="cr-version">
            <div><b>{v.label || when(v.created)}</b><small>{v.label ? `${when(v.created)} · ` : ''}{t('side.count', v.nodes)}</small></div>
            <button onClick={() => void restore(v)}>{t('versions.restore')}</button>
            <button className="cr-lib-del" title={t('home.delete')} onClick={() => void deleteVersion(project, v.id).then(refresh)}><IconClose size={12} /></button>
          </div>
        ))}
      </div>
    </>
  )
}
