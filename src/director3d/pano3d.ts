import { create } from 'zustand'

import { deliver } from './deliver'
import { vec, type SpaceSettings } from './model'

export const usePano3d = create<Record<string, { promptId: string; error: string }>>(() => ({}))

function meshSpace(url: string, panorama: string): SpaceSettings {
  return { kind: 'mesh', url, name: 'pano3d.glb', format: 'glb', shDegree: 0, position: vec(), rotation: vec(), scale: vec(1, 1, 1), groundSnap: true, sourcePanorama: panorama }
}

export function splatSpace(url: string, name: string): SpaceSettings {
  const format = name.split('.').pop()!.toLowerCase() as SpaceSettings['format']
  return { kind: 'splat', url, name, format, shDegree: 0, position: vec(), rotation: vec(180, 0, 0), scale: vec(1, 1, 1), groundSnap: true }
}

export async function panoramaTo3d(nodeId: string, _panorama: string) {
  const set = (promptId: string, error = '') => usePano3d.setState({ [nodeId]: { promptId, error } })
  set('pending')
  try {
    void deliver
    void meshSpace
    throw new Error('全景图转 3D 场景需要本地 MoGe 模型，云端模型渠道暂不支持。')
  } catch (e) {
    set('', e instanceof Error ? e.message : String(e))
  }
}
