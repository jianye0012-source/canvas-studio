import { create } from 'zustand'

import { viewUrl, type FileRef } from '../platform/gateway/api'
import { t } from '../platform/i18n'
import type { Attrs } from './characterAttrs'
import { addSubject, type Subject } from './library'

type Sheet = 'full' | 'avatar' | 'expression' | 'turnaround'

interface CastRow { id: string; style: string; voice: string; attrs: Attrs; refs: Record<Sheet, FileRef> }

const BUILTIN = 'builtin:'

export const isBuiltin = (id: string) => id.startsWith(BUILTIN)

export const useCast = create<{ cast: Subject[] }>(() => ({ cast: [] }))

const subjectOf = ({ id, style, voice, attrs, refs }: CastRow): Subject => ({
  id: `${BUILTIN}${id}`,
  name: t(`cast.${id}.name`),
  kind: 'character',
  description: t(`cast.${id}.bio`),
  created: 0,
  image: viewUrl(refs.full),
  sheets: { avatar: viewUrl(refs.avatar), expression: viewUrl(refs.expression), turnaround: viewUrl(refs.turnaround) },
  voice,
  attrs,
  tags: [t(`cast.style.${style}`)],
  version: 1,
})

let loading: Promise<void> | null = null

/** The starter characters that ship with ComfyReel; the server copies their images into the input folder. */
export function loadCast() {
  loading ??= fetch('/comfyreel/builtin-characters')
    .then(async (res) => (res.ok ? ((await res.json()) as { characters: CastRow[] }).characters : []))
    .then((rows) => useCast.setState({ cast: rows.map(subjectOf) }))
    .catch(() => { loading = null })
  return loading
}

/** A normal, editable library row made from a built-in character. */
export function copyToLibrary(s: Subject): Promise<string> {
  const { id: _, created: __, ...rest } = structuredClone(s)
  return addSubject({ ...rest, version: 1 })
}
