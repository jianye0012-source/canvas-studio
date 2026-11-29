import { create } from 'zustand'

import { call } from '../platform/gateway/api'
import { submitTask, waitTask, type TaskState } from '../platform/gateway/tasks'
import { deliver } from './deliver'
import { vec, type SpaceSettings } from './model'

/** Per director node: the task building its 3D space ('pending' while submitting) and the last error. */
export const usePano3d = create<Record<string, { taskId: string; error: string }>>(() => ({}))

export interface DepthModel { ref: string; label: string }

/** Depth models of the enabled channels, and the one picked in Settings → Default models (empty: the built-in model). */
export async function depthModels(): Promise<{ models: DepthModel[]; preferred: string }> {
  const body = await call<{ models: { ref: string; label: string; channelName: string }[]; defaults: Record<string, string> }>('/api/models?kind=depth')
  const models = (body?.models ?? []).map((m) => ({ ref: m.ref, label: `${m.channelName} · ${m.label}` }))
  const preferred = body?.defaults?.depth ?? ''
  return { models, preferred: models.some((m) => m.ref === preferred) ? preferred : '' }
}

function meshSpace(url: string, panorama: string): SpaceSettings {
  return { kind: 'mesh', url, name: 'pano3d.glb', format: 'glb', shDegree: 0, position: vec(), rotation: vec(), scale: vec(1, 1, 1), groundSnap: true, sourcePanorama: panorama }
}

export function splatSpace(url: string, name: string): SpaceSettings {
  const format = name.split('.').pop()!.toLowerCase() as SpaceSettings['format']
  return { kind: 'splat', url, name, format, shDegree: 0, position: vec(), rotation: vec(180, 0, 0), scale: vec(1, 1, 1), groundSnap: true }
}

/**
 * Panorama to a 3D space: the depth comes from the bundled model on this computer, or, when `model` names a channel's depth
 * model, from that model's depth picture; the server turns it into a textured mesh around the camera.
 */
export async function panoramaTo3d(nodeId: string, panorama: string, model = '') {
  const set = (taskId: string, error = '') => usePano3d.setState({ [nodeId]: { taskId, error } })
  const run = async (spec: Parameters<typeof submitTask>[0]): Promise<TaskState> => {
    const task = await submitTask(spec)
    set(task.id)
    return waitTask(task.id)
  }
  set('pending')
  try {
    const depth = model ? (await run({ kind: 'depth', model, params: { image: panorama }, label: 'pano-depth' })).outputs[0] : undefined
    if (model && !depth) throw new Error('深度模型没有返回结果')
    const done = await run({ kind: 'media', params: { op: 'pano.mesh', src: panorama, ...(depth ? { depth } : {}) }, label: 'pano3d' })
    const url = done.outputs[0]
    if (!url) throw new Error('没有生成 3D 网格')
    deliver(nodeId, (c) => ({ ...c, environment: { ...c.environment, space: meshSpace(url, panorama) } }))
    set('')
  } catch (e) {
    set('', e instanceof Error ? e.message : String(e))
  }
}
