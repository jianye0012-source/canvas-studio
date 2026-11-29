import { create } from 'zustand'

import type { Look } from '../library/library'
import { makeupPrompt } from './makeup'
import { BODY, catchlightPhrases, controlPhrases, FACE_TABS, sentence } from './retouch'

export const blankLook = (): Look => ({ face: {}, light: 'none', makeup: {}, colors: {}, strengths: {}, body: {} })

export const useLook = create<Look>(() => blankLook())

export const lookKey = (state: string | null) => state ?? 'default'

export const setLook = (part: Partial<Look>) => useLook.setState(part)

export const lookParams = ({ face, light, makeup, colors, strengths, body }: Look) => JSON.stringify([face, light, makeup, colors ?? {}, strengths, body])

export function lookInstruction(l: Look): string {
  const body = sentence(controlPhrases(BODY, l.body))
  const face = sentence([...controlPhrases(FACE_TABS.flatMap((x) => x.controls), l.face), ...catchlightPhrases(l.light, l.face)])
  return [body, face, makeupPrompt(l.makeup, l.strengths, l.colors ?? {})].filter(Boolean).join(' ')
}
