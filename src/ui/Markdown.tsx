import type { ReactNode } from 'react'

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g

/** Turns plain text runs into something richer (node chips in agent replies); returns the text itself when it has nothing to change. */
export type Plain = (text: string) => ReactNode

const same: Plain = (s) => s

function inline(text: string, plain: Plain = same): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{plain(part.slice(2, -2))}</strong>
    if (/^\*[^*\s]/.test(part) && part.endsWith('*') && part.length > 2) return <em key={i}>{plain(part.slice(1, -1))}</em>
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      const rich = plain(part.slice(1, -1))
      return typeof rich === 'string' ? <code key={i}>{rich}</code> : <span key={i}>{rich}</span>
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part)
    if (link) return <a key={i} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a>
    const rich = plain(part)
    return typeof rich === 'string' ? rich : <span key={i}>{rich}</span>
  })
}

export function Markdown({ text, rich }: { text: string; rich?: Plain }) {
  const out: ReactNode[] = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.startsWith('```')) {
      const body: string[] = []
      while (++i < lines.length && !lines[i].startsWith('```')) body.push(lines[i])
      out.push(<pre key={i}>{body.join('\n')}</pre>)
      continue
    }
    if (line.trim().startsWith('|')) {
      const rows: string[][] = []
      for (; i < lines.length && lines[i].trim().startsWith('|'); i++) {
        if (!/^\s*\|[\s:|-]+\|?\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
      }
      i--
      out.push(
        <table key={i}>
          <tbody>{rows.map((r, j) => <tr key={j}>{r.map((c, k) => (j ? <td key={k}>{inline(c, rich)}</td> : <th key={k}>{inline(c, rich)}</th>))}</tr>)}</tbody>
        </table>,
      )
      continue
    }
    if (/^\s*>/.test(line)) {
      const quoted: string[] = []
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quoted.push(lines[i].replace(/^\s*>\s?/, ''))
      i--
      out.push(<blockquote key={i}>{quoted.filter((q) => q.trim()).map((q, j) => <p key={j}>{inline(q, rich)}</p>)}</blockquote>)
      continue
    }
    const list = /^\s*(?:[-*]|\d+\.)\s+/.exec(line)
    if (list) {
      const ordered = /\d/.test(list[0])
      const items: string[] = []
      for (; i < lines.length && /^\s*(?:[-*]|\d+\.)\s+/.test(lines[i]); i++) items.push(lines[i].replace(/^\s*(?:[-*]|\d+\.)\s+/, ''))
      i--
      const children = items.map((t, j) => <li key={j}>{inline(t, rich)}</li>)
      out.push(ordered ? <ol key={i}>{children}</ol> : <ul key={i}>{children}</ul>)
      continue
    }
    const heading = /^#{1,4}\s+(.*)$/.exec(line)
    if (heading) out.push(<p key={i} className="cr-md-h">{inline(heading[1], rich)}</p>)
    else if (line.trim()) out.push(<p key={i}>{inline(line, rich)}</p>)
  }
  return <div className="cr-md">{out}</div>
}
