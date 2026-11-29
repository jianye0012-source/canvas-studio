import { t } from '../../platform/i18n'
import type { BarCtx } from './tools'

export const block = (reason: string | undefined) => ({ disabled: !!reason, title: reason })

export function sizeLimit(dims: [number, number] | null, { max, min, inclusive }: { max: number; min?: number; inclusive?: boolean }): string | undefined {
  if (!dims) return undefined
  if (dims.some((d) => (inclusive ? d >= max : d > max))) return t('parity.oversize', max)
  if (min && dims.some((d) => d < min)) return t('parity.undersize', min)
  return undefined
}

export const silent = (c: BarCtx) => (c.audio === false ? t('tb.noAudio') : undefined)