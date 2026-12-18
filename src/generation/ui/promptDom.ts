import { t } from '../../platform/i18n'
import { FILLERS } from '../../audio/speech'

interface Mention { name: string; kind: string; thumb?: string }

export interface PromptContext { mentions: Mention[]; cameras: string[]; muted: boolean }

const ICONS: Record<string, string> = {
  camera: '<rect x="2.5" y="5.5" width="11" height="9" rx="1.5"/><path d="M13.5 9l4-2.2v6.4l-4-2.2"/>',
  image: '<rect x="3" y="3.5" width="14" height="13" rx="2.5"/><path d="M3.5 14l4-4.5 3.5 3.5 2-2 3.5 3.5"/>',
  video: '<rect x="3" y="3.5" width="14" height="13" rx="2.5"/><path d="M8.5 7.5v5l4-2.5z"/>',
  audio: '<path d="M4 8v4M7 5.5v9M10 3.5v13M13 6.5v7M16 8.5v3"/>',
  text: '<rect x="3" y="3.5" width="14" height="13" rx="2.5"/><path d="M6.5 8h7M6.5 11.5h4.5"/>',
  mark: '<path d="M10 17s5.5-5 5.5-9a5.5 5.5 0 00-11 0c0 4 5.5 9 5.5 9z"/><circle cx="10" cy="8" r="1.8"/>',
}

const SVG_ATTRS = 'width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function pattern(ctx: PromptContext): RegExp {
  const names = ctx.mentions.map((m) => m.name).sort((a, b) => b.length - a.length).map(escape)
  const fillers = Object.keys(FILLERS).map(escape).join('|')
  return new RegExp(`\\{\\{CameraPreset\\s+(\\d+)\\}\\}|<#([\\d.]+)#>|\\((${fillers})\\)|\\[(?:Mark |标记)(\\d+)\\]${names.length ? `|@(${names.join('|')})` : ''}`, 'g')
}

function icon(kind: string, thumb?: string): HTMLElement {
  const box = document.createElement('span')
  box.className = `cr-pchip-icon is-${kind}`
  if (thumb) {
    const img = document.createElement('img')
    img.src = thumb
    img.draggable = false
    box.append(img)
  } else box.innerHTML = `<svg ${SVG_ATTRS}>${ICONS[kind] ?? ICONS.image}</svg>`
  return box
}

function chip(token: string, kind: string, label: string, extra?: HTMLElement): HTMLElement {
  const el = document.createElement('span')
  el.contentEditable = 'false'
  el.className = `cr-pchip cr-pchip-${kind}`
  el.dataset.token = token
  if (extra) el.append(extra)
  const text = document.createElement('span')
  text.textContent = label
  el.append(text)
  return el
}

function build(m: RegExpExecArray, ctx: PromptContext): HTMLElement {
  if (m[1]) {
    const n = Number(m[1])
    const el = chip(m[0], 'camera', ctx.cameras[n - 1] || `${t('gen.camera')}${n}`, icon('camera'))
    el.dataset.camera = m[1]
    if (ctx.muted) {
      el.classList.add('is-muted')
      el.title = t('pchip.deferred')
    }
    return el
  }
  if (m[2]) return chip(m[0], 'code', m[0])
  if (m[3]) return chip(m[0], 'code', `(${t(`filler.${m[3]}`)})`)
  if (m[4]) return chip(m[0], 'mark', t('mark.label', Number(m[4])), icon('mark'))
  const mention = ctx.mentions.find((x) => x.name === m[5])!
  const el = chip(m[0], 'mention', mention.name, icon(mention.kind, mention.thumb))
  el.draggable = true
  const swap = document.createElement('span')
  swap.className = 'cr-pchip-swap'
  swap.title = t('pchip.swap')
  swap.innerHTML = `<svg ${SVG_ATTRS}><path d="M4 7h11l-3-3M16 13H5l3 3"/></svg>`
  el.append(swap)
  return el
}

export function chipSpan(root: HTMLElement, chip: HTMLElement): [number, number] {
  const before = document.createRange()
  before.selectNodeContents(root)
  before.setEndBefore(chip)
  const at = readPrompt(before.cloneContents()).length
  return [at, at + chip.dataset.token!.length]
}

export function offsetAt(root: HTMLElement, x: number, y: number): number | undefined {
  const range = document.caretRangeFromPoint(x, y)
  if (!range || !root.contains(range.startContainer)) return
  const before = document.createRange()
  before.selectNodeContents(root)
  before.setEnd(range.startContainer, range.startOffset)
  return readPrompt(before.cloneContents()).length
}

export function renderPrompt(el: HTMLElement, value: string, ctx: PromptContext) {
  el.replaceChildren()
  let at = 0
  for (const m of value.matchAll(pattern(ctx))) {
    if (m.index > at) el.append(value.slice(at, m.index))
    el.append(build(m, ctx))
    at = m.index + m[0].length
  }
  el.append(value.slice(at))
  if (value.endsWith('\n')) {
    const tail = document.createElement('br')
    tail.dataset.tail = '1'
    el.append(tail)
  }
}

function read(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
  if (!(node instanceof HTMLElement)) return ''
  if (node.dataset.token) return node.dataset.token
  if (node.tagName === 'BR') return node.dataset.tail ? '' : '\n'
  return Array.from(node.childNodes, read).join('')
}

export function readPrompt(root: Node): string {
  const children = Array.from(root.childNodes)
  const last = children[children.length - 1]
  return children.map((c) => (c === last && c instanceof HTMLBRElement ? '' : read(c))).join('')
}

const carets = new WeakMap<HTMLElement, [number, number]>()

export function selectionOf(el: HTMLElement): [number, number] | undefined {
  const sel = getSelection()
  if (!sel?.rangeCount || !el.contains(sel.anchorNode)) return carets.get(el)
  const range = sel.getRangeAt(0)
  const offset = (node: Node, at: number) => {
    const before = document.createRange()
    before.selectNodeContents(el)
    before.setEnd(node, at)
    return readPrompt(before.cloneContents()).length
  }
  const span: [number, number] = [offset(range.startContainer, range.startOffset), offset(range.endContainer, range.endOffset)]
  carets.set(el, span)
  return span
}

export function placeCaret(el: HTMLElement, offset: number) {
  const range = document.createRange()
  range.setStart(el, 0)
  let left = offset
  for (const child of Array.from(el.childNodes)) {
    const size = read(child).length
    if (child.nodeType === Node.TEXT_NODE && left <= size) {
      range.setStart(child, left)
      break
    }
    if (left < size) {
      range.setStartBefore(child)
      break
    }
    left -= size
    range.setStartAfter(child)
  }
  range.collapse(true)
  const sel = getSelection()!
  sel.removeAllRanges()
  sel.addRange(range)
  carets.set(el, [offset, offset])
}
