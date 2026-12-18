import { AUTO_RATIO, type Kind } from './models'

const last: Partial<Record<Kind, { model?: string; ratio?: string }>> = {}

/** The model and aspect ratio last used for a kind of node in this session: a new node of that kind starts from them. */
export function rememberUse(kind: Kind | undefined, part: { model?: string; ratio?: string }) {
  if (kind !== 'image' && kind !== 'video') return
  const { ratio, ...rest } = part
  last[kind] = { ...last[kind], ...rest, ...(ratio && ratio !== AUTO_RATIO ? { ratio } : {}) }
}

export const lastUse = (kind: Kind) => last[kind] ?? {}
