import type { ChainPlan, ReelNode } from '../canvas/store'
import type { Built } from './ops'

export interface ChainDef {
  step: (node: ReelNode, plan: ChainPlan, index: number, done: string[][]) => Promise<Built>
  /** Runs after the last step put its files on the node; `done` holds every step's files. */
  finish?: (nodeId: string, plan: ChainPlan, done: string[][]) => Promise<void>
}

const chains: Record<string, ChainDef> = {}

export const defineChain = (kind: string, def: ChainDef) => { chains[kind] = def }

export const chainDef = (kind: string): ChainDef | undefined => chains[kind]
