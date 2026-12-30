import { annotated, uploadFile } from '../platform/gateway/api'
import { saveAs } from '../platform/download'
import { loadFonts } from '../fonts/library'
import { t } from '../platform/i18n'
import { mediaTask, type Built } from '../generation/ops'
import { rightOf } from '../canvas/placement'
import { cappedSize, widestOf, ratioSize } from './outSize'
import { nodeById, useReel, type NodeOf } from '../canvas/store'
import { covers, dbToGain, fadesOf, mainClips, mainTrack, round, videoEnd, type TextItem, type Timeline } from './model'
import { STILL } from './motion'
import { syncedTimeline, sourceUrl } from './sources'
import { drawText, shownTexts, textBox, wordsOf } from './text'

export const EXPORT_HEIGHTS = [480, 720, 1080]

export const shownHeight = (heights: number[], picked: number | null) => (picked !== null && heights.includes(picked) ? picked : heights[heights.length - 1])
export const EXPORT_FORMATS = ['mp4', 'webm'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]
export const FPS = 30
const TRANSITION_KIND: Record<string, string> = { fade: 'fade', dissolve: 'fade', fadeblack: 'black', fadewhite: 'white' }

/** The cut's picture size: of the aspect the user chose, else of its widest clip; its short side at most `short`. */
export const outputSize = (tl: Timeline, short: number): [number, number] => {
  const widest = widestOf(mainClips(tl).map((c) => [c.width, c.height]))
  return (tl.ratio && ratioSize(tl.ratio, widest, short)) || cappedSize(widest, short)
}

export function exportHeight(node: NodeOf<'video'>): number {
  const v = parseInt(node.data.settings.resolution)
  return EXPORT_HEIGHTS.includes(v) ? v : 1080
}

const context = (w: number, h: number) => {
  const canvas = new OffscreenCanvas(w, h)
  return [canvas, canvas.getContext('2d') as unknown as CanvasRenderingContext2D] as const
}

function pieces(item: TextItem): { item: TextItem; word: number }[] {
  const n = item.style.highlight ? wordsOf(item.text).length : 0
  if (!n) return [{ item, word: -1 }]
  const step = (item.endTime - item.startTime) / n
  return Array.from({ length: n }, (_, word) => ({ item: { ...item, startTime: item.startTime + word * step, endTime: item.startTime + (word + 1) * step }, word }))
}

async function overlays(tl: Timeline, width: number, height: number, end: number) {
  const items = shownTexts(tl)
    .filter((x) => x.text.trim() && x.startTime < end && x.endTime - x.startTime > 1e-3)
    .sort((a, b) => a.track - b.track)
    .flatMap(pieces)
    .filter((p) => p.item.startTime < end)
  await loadFonts(items.map((p) => p.item.style.fontFamily))
  const [, probe] = context(1, 1)
  return Promise.all(items.map(async ({ item, word }, i) => {
    const { box, pad } = textBox(probe, item, width, height)
    const x = Math.floor(box.left - pad)
    const y = Math.floor(box.top - pad)
    const [canvas, ctx] = context(Math.ceil(box.left + box.width + pad) - x, Math.ceil(box.top + box.height + pad) - y)
    ctx.translate(-x, -y)
    drawText(ctx, item, width, height, STILL, word)
    const url = await uploadFile(await canvas.convertToBlob({ type: 'image/png' }), `text-${Date.now()}-${i}.png`)
    return {
      image: annotated(url), x, y, box: [box.left, box.top, box.width, box.height].map(round), start: round(item.startTime), duration: round(Math.min(end, item.endTime) - item.startTime),
      ...(item.animation ? { animation: item.animation } : {}),
    }
  }))
}

export async function timelineGraph(node: NodeOf<'video'>): Promise<Built> {
  const tl = await syncedTimeline(node)
  useReel.getState().patch(node.id, { timeline: tl })
  if (!mainClips(tl).length) throw new Error(t('edit.noClips'))
  const end = videoEnd(tl)
  const [width, height] = outputSize(tl, exportHeight(node))
  const src = (id: string) => {
    const url = sourceUrl(id)
    if (!url) throw new Error(t('edit.missingSource'))
    return annotated(url)
  }
  const main = mainTrack(tl)
  const k = width / outputSize(tl, 1080)[0]
  const video = tl.clips.filter((c) => c.type === 'video' && !tl.videoTrackHiddenPerTrack[c.zIndex]).map((c) => ({
    src: src(c.sourceNodeId), start: c.startTime, duration: c.duration, offset: c.sourceOffset, speed: c.speed ?? 1, track: main - c.zIndex,
    ...(c.transform ? { transform: [[c.transform[0][0], 0, round(c.transform[0][2] * k)], [0, c.transform[1][1], round(c.transform[1][2] * k)]] } : {}),
    ...(c.maskShape ? { maskShape: c.maskShape } : {}),
    fit: covers(tl) ? 'cover' : 'contain',
    muted: !!c.embedAudioMuted || !!tl.videoAudioMutedPerTrack[c.zIndex] || dbToGain(c.decibel) === 0,
    volume: tl.videoAudioVolume * dbToGain(c.decibel),
    ...(c.transitionIn && c.zIndex === main ? { transition: { type: TRANSITION_KIND[c.transitionIn.type], duration: c.transitionIn.duration } } : {}),
    ...(c.zIndex === main ? { fadeIn: fadesOf(tl, c)[0], fadeOut: fadesOf(tl, c)[1] } : {}),
  }))
  const audio = tl.clips.filter((c) => {
    const track = c.zIndex - tl.videoTrackCount
    return c.type === 'audio' && !tl.audioTrackHiddenPerTrack[track] && !tl.audioTrackMutedPerTrack[track] && c.startTime < end
  }).map((c) => ({
    src: src(c.sourceNodeId), start: c.startTime, duration: Math.min(c.duration, end - c.startTime), offset: c.sourceOffset, speed: c.speed ?? 1,
    volume: tl.audioTrackVolume * dbToGain(c.decibel), fadeIn: fadesOf(tl, c)[0], fadeOut: fadesOf(tl, c)[1],
  }))
  const format = formats.get(node.id) ?? 'mp4'
  formats.delete(node.id)
  const spec = { width, height, fps: FPS, duration: end, format, video, audio, overlays: await overlays(tl, width, height, end) }
  return mediaTask('timeline.render', { timeline: spec, prefix: 'edit' })
}

const local = new Set<string>()
const formats = new Map<string, ExportFormat>()

export function exportAs(nodeId: string, format: ExportFormat, toDisk: boolean) {
  formats.set(nodeId, format)
  if (toDisk) local.add(nodeId)
}

export function finishRender(nodeId: string, file: string, target?: string) {
  const node = nodeById(nodeId)
  if (!node) return
  if (local.delete(nodeId)) {
    saveAs(file, `${t('edit.resultName', node.data.name)}.${new URL(file, location.href).searchParams.get('filename')?.split('.').pop() ?? 'mp4'}`)
    return
  }
  const { addNode, link } = useReel.getState()
  const id = addNode('video', rightOf(node), { outputs: [file], name: t('edit.resultName', node.data.name) }, target)
  link(nodeId, id)
  useReel.getState().patch(nodeId, { exported: id })
  return nodeById(id)
}
