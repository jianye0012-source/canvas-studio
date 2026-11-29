import { deriveOp, label } from '../canvas/derive'
import { uuid } from '../platform/id'
import { nodeById, useReel, type ReelNode } from '../canvas/store'
import { useEdit } from './editStore'
import { compact, freeAudioTrack, normalizeTracks, type Clip } from './model'

export const MAX_VOCAL_SOURCE = 180

export type Stem = 'vocals' | 'instrumental' | 'sfx'

function settled(id: string): Promise<ReelNode | undefined> {
  return new Promise((resolve) => {
    const check = () => {
      const n = nodeById(id)
      if (n && (n.data.job || !(n.data.outputs.length || n.data.error))) return
      unsub()
      resolve(n)
    }
    const unsub = useReel.subscribe(check)
    check()
  })
}

export async function separateVocals(editId: string, clip: Clip, stem: Stem, sound = '') {
  const source = nodeById(clip.sourceNodeId)
  if (!source) return
  const id = deriveOp(source, stem === 'sfx' ? { type: 'separate', stem, sound } : { type: 'separate', stem }, label(`edit.stemName.${stem}`, source.data.name), 'audio')
  const done = await settled(id)
  const { nodeId, tl, commit } = useEdit.getState()
  const target = tl.clips.find((c) => c.id === clip.id)
  if (!done?.data.outputs.length || nodeId !== editId || !target || target.embedAudioMuted) return
  const audio: Clip = {
    id: uuid(), sourceNodeId: id, type: 'audio', zIndex: freeAudioTrack(tl, target), startTime: target.startTime, duration: target.duration, sourceOffset: target.sourceOffset,
    sourceDuration: target.sourceDuration, width: 0, height: 0, decibel: 0, linkedVideoClipId: target.id, ...(target.speed ? { speed: target.speed } : {}),
  }
  commit(compact(normalizeTracks({
    ...tl, audioSourceNodeIds: [...tl.audioSourceNodeIds, id],
    clips: [...tl.clips.map((x) => (x.id === target.id ? { ...x, embedAudioMuted: true } : x)), audio],
  })))
  useReel.getState().link(id, editId)
}
