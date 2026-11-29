import { create } from 'zustand'

import { t } from '../../platform/i18n'
import { ask } from '../../platform/llm'
import { deliver } from '../deliver'
import { applyImport, extractJson, parseScene, type ImportMode, type SceneImport } from './parse'
import { JSON_ONLY_SYSTEM, SCENE_ANALYSIS_PROMPT } from './prompt'

export type ImportSource = { kind: 'image'; url: string } | { kind: 'json'; text: string }

export interface ImportState { busy: boolean; error: string; warning: string }

export const useSceneImport = create<Record<string, ImportState>>(() => ({}))

const IDLE: ImportState = { busy: false, error: '', warning: '' }

const setState = (nodeId: string, state: Partial<ImportState>) => useSceneImport.setState((s) => ({ [nodeId]: { ...IDLE, ...s[nodeId], ...state } }))

async function analyze(image: string): Promise<SceneImport> {
  for (let attempt = 0; ; attempt++) {
    const data = await ask(SCENE_ANALYSIS_PROMPT, JSON_ONLY_SYSTEM, [image]).then((text) => parseScene(extractJson(text))).catch((e) => { if (attempt) throw e; return null })
    if (data) return data
    if (attempt) throw new Error(t('d3i.noScene'))
  }
}

export async function importScene(nodeId: string, source: ImportSource, mode: ImportMode): Promise<boolean> {
  setState(nodeId, { busy: true, error: '', warning: '' })
  try {
    let data: SceneImport
    if (source.kind === 'json') {
      const parsed = parseScene(extractJson(source.text))
      if (!parsed) throw new Error(t('d3i.jsonMissing'))
      data = parsed
    } else {
      data = await analyze(source.url)
    }
    deliver(nodeId, (c) => applyImport(c, data, mode).composition)
    setState(nodeId, { busy: false })
    return true
  } catch (e) {
    setState(nodeId, { busy: false, error: e instanceof Error ? e.message : String(e) })
    return false
  }
}
