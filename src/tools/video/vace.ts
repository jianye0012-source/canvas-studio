import { t } from '../../platform/i18n'

const MAX_SECONDS = 15

export const vaceMissing = (): string | undefined => undefined

export function noVace(length: number): string | undefined {
  return length > MAX_SECONDS ? t('vt.subject.tooLong') : undefined
}
