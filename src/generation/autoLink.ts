import { create } from 'zustand'

import { currentOutput, upstream, type ReelNode } from '../canvas/store'

const KEY = 'comfyreel.autoLink'
const WORD = /[A-Za-z0-9_]/

function stored(): boolean {
  try { return localStorage.getItem(KEY) !== '0' } catch { return true }
}

export const useAutoLink = create<{ on: boolean }>(() => ({ on: stored() }))

export function setAutoLink(on: boolean) {
  useAutoLink.setState({ on })
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch { }
}

export interface Hit { start: number; end: number; name: string }

export function autoLinks(node: ReelNode): Hit[] {
  const text = node.data.prompt
  const lower = text.toLowerCase()
  const names = upstream(node.id).filter((n) => n.type !== 'text' && currentOutput(n) && n.data.name.trim()).map((n) => n.data.name.trim())
  const hits: Hit[] = []
  for (const name of names) {
    const key = name.toLowerCase()
    for (let at = lower.indexOf(key); at >= 0; at = lower.indexOf(key, at + 1)) {
      const end = at + key.length
      const bounded = !(WORD.test(name[0]) && WORD.test(text[at - 1] ?? '')) && !(WORD.test(name[name.length - 1]) && WORD.test(text[end] ?? ''))
      if (bounded && text[at - 1] !== '@') hits.push({ start: at, end, name })
    }
  }
  return hits.sort((a, b) => b.end - b.start - (a.end - a.start)).filter((h, i, all) => !all.slice(0, i).some((o) => h.start < o.end && o.start < h.end)).sort((a, b) => a.start - b.start)
}

export const applyLinks = (text: string, hits: Hit[]) => hits.reduceRight((s, h) => `${s.slice(0, h.start)}@${h.name}${s.slice(h.end)}`, text)
