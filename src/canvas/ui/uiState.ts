import { create } from 'zustand'

const KEY = 'comfyreel.canvas'

type Panel = 'assets' | 'history' | 'library' | 'versions' | null

interface Prefs { minimap: boolean; hideEdges: boolean; snap: boolean; comfyGestures: boolean; hoverPlay: boolean; edgeFlow: boolean }

/** The node and side of a + handle the history was opened from: what is picked there is linked to that node. */
export interface HistoryFrom { id: string; source: boolean; at: { x: number; y: number } }

type PickTo = { refs: string } | 'agent' | null

interface UiState extends Prefs {
  panel: Panel
  library: 'history' | 'saved' | 'uploads'
  historyFrom: HistoryFrom | null
  pickTo: PickTo
  assetSearch: boolean
  shortcuts: boolean
  instances: boolean
  settings: boolean
  view: 'canvas' | 'storyboard'
  setView: (view: 'canvas' | 'storyboard') => void
  toggle: (key: keyof Prefs) => void
  setPanel: (panel: Panel) => void
  setShortcuts: (open: boolean) => void
}

function loadPrefs(): Prefs {
  const base = { minimap: false, hideEdges: false, snap: false, comfyGestures: false, hoverPlay: true, edgeFlow: true }
  try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return base }
}

export const useUi = create<UiState>((set, get) => ({
  ...loadPrefs(),
  panel: null,
  library: 'history',
  historyFrom: null,
  pickTo: null,
  assetSearch: false,
  shortcuts: false,
  instances: false,
  settings: false,
  view: 'canvas',
  setView: (view) => set({ view }),
  toggle: (key) => {
    set({ [key]: !get()[key] } as Partial<Prefs>)
    const { minimap, hideEdges, snap, comfyGestures, hoverPlay, edgeFlow } = get()
    try { localStorage.setItem(KEY, JSON.stringify({ minimap, hideEdges, snap, comfyGestures, hoverPlay, edgeFlow })) } catch { }
  },
  setPanel: (panel) => set({ panel: get().panel === panel ? null : panel }),
  setShortcuts: (shortcuts) => set({ shortcuts }),
}))
