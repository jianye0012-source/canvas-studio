import { videoDims } from '../platform/media'
import { currentOutput, isEdit, nodeById, upstream, type ReelNode } from '../canvas/store'
import { emptyTimeline, syncSources, type Source, type Timeline } from './model'

interface Meta { duration: number; width: number; height: number }

const metas = new Map<string, Promise<Meta>>()
const peaks = new Map<string, Promise<Float32Array>>()

export function probe(url: string): Promise<Meta> {
  if (!metas.has(url)) {
    metas.set(url, videoDims(url).then(([width, height, duration]) => ({ duration: Number.isFinite(duration) ? duration : 0, width, height }), () => {
      metas.delete(url)
      return { duration: 0, width: 0, height: 0 }
    }))
  }
  return metas.get(url)!
}

/**
 * The size of the file behind a node, asked twice before giving up: a media element that has not loaded
 * yet reports no duration, and taking that at face value makes a zero long clip instead of an error.
 */
export async function measured(node: ReelNode): Promise<Meta> {
  const url = currentOutput(node)!
  const first = await probe(url)
  const meta = first.duration ? first : await probe(url)
  if (!meta.duration) throw new Error(`the page could not read the file of "${node.data.name}"; call again`)
  return meta
}

const strips = new Map<string, Promise<{ step: number; frames: string[] }>>()

const stepFor = (duration: number) => (duration <= 15 ? 0.5 : duration <= 60 ? 1 : duration <= 180 ? 2 : duration <= 600 ? 5 : 10)

export function filmstrip(url: string): Promise<{ step: number; frames: string[] }> {
  if (!strips.has(url)) {
    strips.set(url, new Promise((resolve) => {
      const v = document.createElement('video')
      const frames: string[] = []
      let step = 1
      const grab = () => {
        const c = document.createElement('canvas')
        c.height = 64
        c.width = Math.round(64 * v.videoWidth / Math.max(1, v.videoHeight))
        c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
        frames.push(c.toDataURL('image/webp', 0.6))
        const next = frames.length * step
        if (next < v.duration) v.currentTime = next
        else { v.removeAttribute('src'); resolve({ step, frames }) }
      }
      v.muted = true
      v.preload = 'auto'
      v.onloadeddata = () => { step = stepFor(v.duration); v.currentTime = 0.01 }
      v.onseeked = grab
      v.onerror = () => resolve({ step, frames })
      v.src = url
    }))
  }
  return strips.get(url)!
}

export function waveform(url: string, buckets = 2000): Promise<Float32Array> {
  if (!peaks.has(url)) {
    peaks.set(url, fetch(url).then((r) => r.arrayBuffer()).then((buf) => new OfflineAudioContext(1, 1, 8000).decodeAudioData(buf)).then((audio) => {
      const data = audio.getChannelData(0)
      const out = new Float32Array(buckets)
      const step = data.length / buckets
      for (let i = 0; i < buckets; i++) {
        let m = 0
        for (let j = Math.floor(i * step); j < Math.floor((i + 1) * step); j++) m = Math.max(m, Math.abs(data[j]))
        out[i] = m
      }
      return out
    }).catch(() => new Float32Array(0)))
  }
  return peaks.get(url)!
}

export const sourceUrl = (id: string) => {
  const n = nodeById(id)
  return n ? currentOutput(n) : null
}

export async function connectedSources(node: ReelNode): Promise<Source[]> {
  const ups = upstream(node.id).filter((n) => (n.type === 'video' || n.type === 'audio') && currentOutput(n))
  return Promise.all(ups.map(async (n) => {
    const meta = await probe(currentOutput(n)!)
    return { id: n.id, kind: n.type as 'video' | 'audio', ...meta }
  }))
}

export async function syncedTimeline(node: ReelNode): Promise<Timeline> {
  const current = nodeById(node.id) ?? node
  return syncSources({ ...emptyTimeline(), ...(isEdit(current) ? current.data.timeline : undefined) }, await connectedSources(current))
}
