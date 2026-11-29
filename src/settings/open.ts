import { create } from 'zustand'

export type SettingsTab = 'channels' | 'defaults' | 'skills' | 'mcp' | 'agent' | 'general'

/** The settings center (模型渠道, Skill, MCP, Agent, 通用): open state and the tab shown. */
export const useSettingsCenter = create<{ open: boolean; tab: SettingsTab }>(() => ({ open: false, tab: 'channels' }))

export const openSettings = (tab: SettingsTab = 'channels') => useSettingsCenter.setState({ open: true, tab })
export const openChannels = () => openSettings('channels')
export const closeSettings = () => useSettingsCenter.setState({ open: false })
