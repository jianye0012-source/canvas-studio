import { round, type Rect, type TextItem, type TextStyle, type Timeline } from './model'
import { STILL, type Motion } from './motion'

export const FONT = '"Source Han Sans CN", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'
export const fontOf = (s: TextStyle) => (s.fontFamily ? `"${s.fontFamily}", ${FONT}` : FONT)

export const DEFAULT_STYLE: TextStyle = {
  fontSize: 56, fontWeight: 600, color: '#FFFFFF', strokeColor: '#FFFFFF', strokeWidth: 0, background: '#000000', backgroundOpacity: 0, x: 50, y: 88, width: 86, scale: 100, presetId: 'plain',
  letterSpacing: 0, lineHeight: 1.4, radius: 0, blur: 0, highlight: false, highlightColor: '#FFFFFF', highlightBackground: '#000000',
}
export const TEXT_STYLE: TextStyle = { fontSize: 96, fontWeight: 700, color: '#FFFFFF', strokeColor: '#000000', strokeWidth: 0, background: '#000000', backgroundOpacity: 0, x: 50, y: 50, width: 80 }

const blocked = (others: TextItem[], at: number, len: number) => others.find((o) => at < o.endTime - 1e-6 && at + len > o.startTime + 1e-6)

export function nextFree(others: TextItem[], start: number, len: number) {
  let at = start
  for (let o = blocked(others, at, len); o; o = blocked(others, at, len)) at = o.endTime
  return round(at)
}

export function nearestFree(others: TextItem[], start: number, len: number) {
  return [start, ...others.flatMap((o) => [o.endTime, o.startTime - len])].filter((v) => v >= 0 && !blocked(others, v, len)).sort((a, b) => Math.abs(a - start) - Math.abs(b - start))[0]
}

const UNIT =/[⺀-鿿豈-﫿＀-￯]|[^\s⺀-鿿豈-﫿＀-￯]+/g

export const wordsOf = (text: string) => [...text.matchAll(UNIT)].map((m) => [m.index, m.index + m[0].length] as const)

export function wordAt(item: TextItem, t: number) {
  if (!item.style.highlight) return -1
  const n = wordsOf(item.text).length
  return Math.min(n - 1, Math.floor(((t - item.startTime) / (item.endTime - item.startTime)) * n))
}

interface Line { text: string; start: number }

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): Line[] {
  const lines: Line[] = []
  let at = 0
  for (const para of text.split('\n')) {
    let line = ''
    let start = at
    for (const ch of para) {
      if (line && ctx.measureText(line + ch).width > max) {
        const space = line.lastIndexOf(' ')
        if (space > 0 && ch !== ' ') {
          lines.push({ text: line.slice(0, space), start })
          start += space + 1
          line = line.slice(space + 1) + ch
        } else {
          lines.push({ text: line, start })
          start += line.length
          line = ch.trim()
          if (!line) start += ch.length
        }
      } else line += ch
    }
    lines.push({ text: line, start })
    at += para.length + 1
  }
  return lines
}

function layout(ctx: CanvasRenderingContext2D, item: TextItem, width: number, height: number) {
  const s = item.style
  const k = height / 1080
  const size = s.fontSize * k
  ctx.font = `${s.fontWeight} ${size}px ${fontOf(s)}`
  ctx.letterSpacing = `${(s.letterSpacing ?? 0) * k}px`
  const lines = wrap(ctx, item.text, (s.width / 100) * width)
  const lineH = size * (s.lineHeight ?? 1.4)
  const cx = (s.x / 100) * width
  const cy = (s.y / 100) * height
  const top = cy - (lines.length * lineH) / 2
  const w = Math.max(...lines.map((l) => ctx.measureText(l.text).width)) + size * 0.8
  const box = { left: cx - w / 2, top: top - size * 0.2, width: w, height: lines.length * lineH + size * 0.4 }
  return { k, size, lines, lineH, cx, cy, top, box, zoom: (s.scale ?? 100) / 100 }
}

export function textBox(ctx: CanvasRenderingContext2D, item: TextItem, width: number, height: number): { box: Rect; pad: number } {
  const { k, size, box, cx, cy, zoom } = layout(ctx, item, width, height)
  const scaled = { left: cx + (box.left - cx) * zoom, top: cy + (box.top - cy) * zoom, width: box.width * zoom, height: box.height * zoom }
  return { box: scaled, pad: Math.ceil((size * 0.3 + item.style.strokeWidth * k + 20 * k + (item.style.blur ?? 0) * k * 2) * zoom) }
}

export function drawText(ctx: CanvasRenderingContext2D, item: TextItem, width: number, height: number, m: Motion = STILL, word = -1) {
  const s = item.style
  ctx.save()
  const { k, size, lines, lineH, cx, cy, top, box, zoom } = layout(ctx, item, width, height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.translate(cx + m.dx * k, cy + m.dy * k)
  ctx.scale(zoom * m.scale, zoom * m.scale)
  ctx.translate(-cx, -cy)
  const blur = (px: number) => (px > 0 ? `blur(${px}px)` : 'none')
  ctx.filter = blur(m.blur * k)
  if (m.reveal < 1) {
    ctx.beginPath()
    ctx.rect(box.left, box.top, box.width * m.reveal, box.height)
    ctx.clip()
  }
  if (s.backgroundOpacity > 0) {
    ctx.globalAlpha = (m.opacity * s.backgroundOpacity) / 100
    ctx.fillStyle = s.background
    ctx.filter = blur((m.blur + (s.blur ?? 0)) * k)
    ctx.beginPath()
    ctx.roundRect(box.left, box.top, box.width, box.height, (s.radius ?? 0) * k)
    ctx.fill()
    ctx.filter = blur(m.blur * k)
  }
  ctx.globalAlpha = m.opacity
  const [a, b] = wordsOf(item.text)[word] ?? [0, 0]
  const spans = lines.map((line, i) => {
    const from = Math.max(0, a - line.start)
    const to = Math.min(line.text.length, b - line.start)
    const left = cx - ctx.measureText(line.text).width / 2
    return to > from ? { y: top + lineH * (i + 0.5), x: left + ctx.measureText(line.text.slice(0, from)).width, text: line.text.slice(from, to) } : null
  })
  ctx.fillStyle = s.highlightBackground ?? '#000000'
  for (const span of spans) {
    if (!span) continue
    ctx.beginPath()
    ctx.roundRect(span.x - size * 0.1, span.y - lineH / 2, ctx.measureText(span.text).width + size * 0.2, lineH, size * 0.15)
    ctx.fill()
  }
  lines.forEach((line, i) => {
    const y = top + lineH * (i + 0.5)
    if (s.strokeWidth > 0) {
      ctx.lineJoin = 'round'
      ctx.lineWidth = s.strokeWidth * 2 * k
      ctx.strokeStyle = s.strokeColor
      ctx.strokeText(line.text, cx, y)
    }
    if (s.strokeWidth === 0 && s.backgroundOpacity === 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.9)'
      ctx.shadowBlur = 10 * k
      ctx.shadowOffsetY = 2 * k
    }
    ctx.fillStyle = s.color
    ctx.fillText(line.text, cx, y)
    ctx.shadowColor = 'transparent'
  })
  ctx.textAlign = 'left'
  ctx.fillStyle = s.highlightColor ?? s.color
  for (const span of spans) if (span) ctx.fillText(span.text, span.x, span.y)
  ctx.restore()
}

export const shownTexts = (tl: Timeline) => [...tl.texts.filter((x) => !tl.textTrackHiddenPerTrack?.[x.track]), ...tl.subtitles.filter((x) => !tl.subtitleTrackHiddenPerTrack?.[x.track])]

export const activeTexts = (items: TextItem[], t: number) => items.filter((x) => x.startTime <= t && t < x.endTime).sort((a, b) => a.track - b.track)
