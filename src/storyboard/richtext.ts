const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const inlineHtml = (md: string) => esc(md).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')

const ITEM = /^\s*([-*]|\d+\.)\s+(.*)$/
const RULE = /^\s*(-{3,}|\*{3,})\s*$/

export function toHtml(md: string): string {
  const out: string[] = []
  let list = ''
  const close = () => { if (list) out.push(`</${list}>`); list = '' }
  for (const line of md.split('\n')) {
    const item = ITEM.exec(line)
    if (item && !RULE.test(line)) {
      const kind = /\d/.test(item[1]) ? 'ol' : 'ul'
      if (list !== kind) { close(); out.push(`<${kind}>`); list = kind }
      out.push(`<li>${inlineHtml(item[2])}</li>`)
      continue
    }
    close()
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    const level = heading && Math.min(3, heading[1].length)
    if (heading) out.push(`<h${level}>${inlineHtml(heading[2])}</h${level}>`)
    else if (RULE.test(line)) out.push('<hr>')
    else out.push(`<p>${inlineHtml(line) || '<br>'}</p>`)
  }
  close()
  return out.join('')
}

function inlineMd(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/ /g, ' ')
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  if (el.tagName === 'BR') return '\n'
  const inner = [...el.childNodes].map(inlineMd).join('')
  if (!inner.trim()) return inner
  if (el.tagName === 'B' || el.tagName === 'STRONG' || Number(el.style.fontWeight) >= 600) return `**${inner}**`
  if (el.tagName === 'I' || el.tagName === 'EM' || el.style.fontStyle === 'italic') return `*${inner}*`
  return inner
}

const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|HR)$/

const isBlock = (node: Node) => node.nodeType === Node.ELEMENT_NODE && BLOCK.test((node as HTMLElement).tagName)

function blockLines(parent: Node, lines: string[]) {
  for (const node of parent.childNodes) {
    const el = node as HTMLElement
    const tag = isBlock(node) ? el.tagName : ''
    if (/^H[1-6]$/.test(tag)) lines.push(`${'#'.repeat(Math.min(3, Number(tag[1])))} ${inlineMd(el).trim()}`)
    else if (tag === 'UL' || tag === 'OL') [...el.children].forEach((li, i) => lines.push(`${tag === 'OL' ? `${i + 1}.` : '-'} ${inlineMd(li).trim()}`))
    else if (tag === 'HR') lines.push('---')
    else if (tag && [...el.childNodes].some(isBlock)) blockLines(el, lines)
    else lines.push(inlineMd(node).replace(/\n$/, ''))
  }
}

export function toMarkdown(root: HTMLElement): string {
  const lines: string[] = []
  blockLines(root, lines)
  return lines.join('\n').trimEnd()
}

const BLOCKS: [RegExp, string, string?][] = [
  [/^#[\s ]$/, 'formatBlock', 'h1'],
  [/^##[\s ]$/, 'formatBlock', 'h2'],
  [/^###[\s ]$/, 'formatBlock', 'h3'],
  [/^[-*][\s ]$/, 'insertUnorderedList'],
  [/^1\.[\s ]$/, 'insertOrderedList'],
  [/^---$/, 'insertHorizontalRule'],
]

const INLINE: [RegExp, string, string][] = [
  [/\*\*([^*]+)\*\*$/, 'b', 'bold'],
  [/(?:^|[^*])\*([^*\s][^*]*)\*$/, 'i', 'italic'],
]

function blockOf(node: Node, root: HTMLElement): Node {
  while (node.parentNode && node.parentNode !== root && !isBlock(node)) node = node.parentNode
  return node
}

function select(node: Node, start: number, end: number) {
  const range = document.createRange()
  range.setStart(node, start)
  range.setEnd(node, end)
  const sel = getSelection()!
  sel.removeAllRanges()
  sel.addRange(range)
}

export function applyShortcut(root: HTMLElement) {
  const sel = getSelection()
  if (!sel?.isCollapsed || sel.anchorNode?.nodeType !== Node.TEXT_NODE) return
  const node = sel.anchorNode
  const before = (node.textContent ?? '').slice(0, sel.anchorOffset)
  const block = blockOf(node, root)
  const plain = block === node || ['P', 'DIV'].includes((block as HTMLElement).tagName)
  const rule = plain && block.textContent === before ? BLOCKS.find(([re]) => re.test(before)) : undefined
  if (rule) {
    select(node, 0, sel.anchorOffset)
    document.execCommand('delete')
    document.execCommand(rule[1], false, rule[2])
    return
  }
  for (const [re, tag, command] of INLINE) {
    const m = re.exec(before)
    if (!m) continue
    select(node, sel.anchorOffset - m[1].length - (tag === 'b' ? 4 : 2), sel.anchorOffset)
    document.execCommand('insertHTML', false, `<${tag}>${esc(m[1])}</${tag}>`)
    if (document.queryCommandState(command)) document.execCommand(command)
    return
  }
}
