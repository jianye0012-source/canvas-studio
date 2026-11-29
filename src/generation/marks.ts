import { create } from 'zustand'

import type { ReelNode } from '../canvas/store'

export interface PromptMark { node: string; x: number; y: number }

const TOKEN = /\[(?:Mark |标记)(\d+)\]/g

export const useMarking = create<{ target: string | null; area: HTMLDivElement | null }>(() => ({ target: null, area: null }))

/** The numbers of the marks whose token is still in the prompt: deleting a mark's chip takes its dot away too. */
export function liveMarks(prompt: string): Set<number> {
  return new Set([...prompt.matchAll(TOKEN)].map((m) => Number(m[1])))
}

export function resolveMarks(node: ReelNode, ups: ReelNode[]): string {
  const marks = node.data.marks ?? []
  return node.data.prompt.replace(TOKEN, (token, n: string) => {
    const mark = marks[Number(n) - 1]
    const source = mark && ups.find((u) => u.id === mark.node)
    if (!source) return token
    return `the subject around ${Math.round(mark.x * 100)}% from the left and ${Math.round(mark.y * 100)}% from the top of @${source.data.name}`
  })
}
