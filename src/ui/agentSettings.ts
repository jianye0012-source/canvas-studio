import { create } from 'zustand'

import { t } from '../platform/i18n'
import { AgentError } from '../platform/llm'
import { toast } from './Toast'

/** Open state of the global Agent settings dialog (mounted once in App, home and editor alike). */
export const useAgentSettings = create<{ open: boolean }>(() => ({ open: false }))

export const openAgentSettings = () => useAgentSettings.setState({ open: true })

export const closeAgentSettings = () => useAgentSettings.setState({ open: false })

/** The "open Agent settings" action for an ask() failure that Agent settings can fix, else undefined. */
export const agentFix = (e: unknown) => (e instanceof AgentError ? { label: t('bot.openSettings'), run: openAgentSettings } : undefined)

const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback)

/** Error toast for an LLM call; offers "open Agent settings" when the agent is the cause. */
export const toastLlmError = (e: unknown, fallback: string) => toast(message(e, fallback), true, agentFix(e))
