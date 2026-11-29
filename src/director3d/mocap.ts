import { snap } from '../platform/snap'
import { frameCount, recordCanvas } from '../three/record'
import { newId, vec, type CharacterTrack, type Composition } from './model'
import { addCharacter } from './ops'
import { patchGlb } from './sam'
import { ensureTrack } from './trackEdit'

export const MOCAP_FPS = 12
export const MOCAP_MAX_SECONDS = 10
const WIDTH = 640

export interface Take { blob: Blob; duration: number }

export async function sampleVideo(video: HTMLVideoElement, live: boolean, seconds: number, onFrame?: (k: number) => void): Promise<Take> {
  const duration = Math.min(MOCAP_MAX_SECONDS, seconds)
  const width = Math.min(WIDTH, snap(video.videoWidth, 2))
  const height = snap((width * video.videoHeight) / video.videoWidth, 2)
  const start = performance.now()
  const blob = await recordCanvas({
    width, height, fps: MOCAP_FPS, duration,
    render: async (t) => {
      if (live) {
        const wait = start + t * 1000 - performance.now()
        if (wait > 0) await new Promise((r) => setTimeout(r, wait))
        return video
      }
      await new Promise<void>((resolve) => {
        video.addEventListener('seeked', () => resolve(), { once: true })
        video.currentTime = t
      })
      return video
    },
    onFrame: (i, n) => onFrame?.((i + 1) / n),
  })
  return { blob, duration: frameCount(duration, MOCAP_FPS) / MOCAP_FPS }
}

/** Motion capture from video needs SAM 3D Body on a local GPU; with cloud channels it is not available. */
export async function captureMotion(_take: Take, _onQueued?: (promptId: string) => void): Promise<{ url: string; info: ReturnType<typeof patchGlb>['info'] }> {
  throw new Error('视频动作捕捉需要本地 3D 人体模型（SAM 3D Body），云端模型渠道暂不支持。')
}

export function addPerformer(c: Composition, motion: Awaited<ReturnType<typeof captureMotion>>, take: Take, at: number, label: string): Composition | null {
  const end = Math.min(c.animation.duration, at + take.duration)
  if (end - at < 0.1) return null
  const [withActor, id] = addCharacter(c, 'mannequin', vec(), 0, {
    label, modelName: 'SAM 3D Body', modelUrl: motion.url, samSkinnedMesh: { format: 'glb', url: motion.url, ...motion.info }, samBoneAdjustments: {}, useMannequin: false, scale: vec(1, 1, 1),
  })
  const [base, ref] = ensureTrack(withActor, id, label)!
  const track = ref.track as CharacterTrack
  const next: CharacterTrack = { ...track, motionClips: [{ id: newId(), motion: 'mocap', source: motion.url, start: at, end }] }
  return { ...base, animation: { ...base.animation, characterTracks: base.animation.characterTracks.map((tr) => (tr.id === next.id ? next : tr)) } }
}
