import { openChat, useBot } from './bot'
import { useAgentMode } from './modes'

const keyOf = (project: string) => `comfyreel.director.${project}`

export function keepSession(project: string) {
  let saved: Partial<ReturnType<typeof useAgentMode.getState>> & { chatId?: string | null } = {}
  try { saved = JSON.parse(localStorage.getItem(keyOf(project)) ?? '{}') } catch { }
  const { chatId, ...director } = saved
  if (director.mode) useAgentMode.setState(director)
  const save = () => {
    const { mode, setter, adapt, preset } = useAgentMode.getState()
    try { localStorage.setItem(keyOf(project), JSON.stringify({ chatId: useBot.getState().chatId, mode, setter, adapt, preset })) } catch { }
  }
  const waitChats = useBot.subscribe((s) => {
    if (!s.chats.length) return
    waitChats()
    if (chatId && !s.chatId && s.chats.some((c) => c.id === chatId)) openChat(chatId).catch(() => {})
  })
  const stopBot = useBot.subscribe((s, prev) => { if (s.chatId !== prev.chatId) save() })
  const stopDirector = useAgentMode.subscribe((s, prev) => { if (s.mode !== prev.mode || s.setter !== prev.setter || s.adapt !== prev.adapt || s.preset !== prev.preset) save() })
  return () => { waitChats(); stopBot(); stopDirector() }
}
