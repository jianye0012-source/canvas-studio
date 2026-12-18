import { t } from '../platform/i18n'
import { toolLabel, toolName, type BotBlock } from './bot'

const toolOf = (use: BotBlock) => (toolName(use.name) === 'apply_tool' && use.input?.tool ? String(use.input.tool) : '')

export function actionLabel(ref: unknown): string {
  const key = typeof ref === 'string' ? ref.trim() : ''
  return key || t('actions.anonymous')
}

export function toolSubject(use: BotBlock): string {
  const tool = toolOf(use)
  return tool ? toolLabel(tool) : toolLabel(use.name)
}

export function toolArg(use: BotBlock): string {
  const input = use.input ?? {}
  const tool = toolOf(use)
  if (tool) return ''
  return String(input.url ?? input.section ?? input.name ?? input.title ?? input.prompt ?? input.text ?? input.tool ?? '').slice(0, 60)
}

export const approvalDetail = (detail: string) => detail
