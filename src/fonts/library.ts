import { create } from 'zustand'

import { api } from '../platform/gateway/api'
import { readPref, writePref } from '../platform/gateway/userStore'
import { lang } from '../platform/i18n'

declare global {
  interface Window { queryLocalFonts?: () => Promise<{ family: string }[]> }
}

type Source = 'uploaded' | 'bundled'
export interface Font { family: string; source: Source; url: string; label?: string; weight?: string }
type Access = 'prompt' | 'granted' | 'denied' | 'unsupported'
interface Download { ready: number; total: number; downloading: boolean; error: string | null }
interface Library extends Download { fonts: { family: string; file: string; zh?: string; weight?: string }[] }

interface FontState {
  fonts: Font[]
  system: string[]
  access: Access
  pinned: string[]
  recent: string[]
  loaded: Set<string>
  download: Download
}

const DIR = 'comfyreel/fonts'
const PREFS = 'fonts'
const RECENT_MAX = 8
const COMMON = ['Microsoft YaHei', 'SimHei', 'SimSun', 'KaiTi', 'FangSong', 'PingFang SC', 'Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Impact']
const FONT_FILE = /\.(ttf|otf|woff2)$/i
const LIBRARY = '/comfyreel/font-library'
const POLL_MS = 2000
const NO_LIBRARY: Library = { fonts: [], ready: 0, total: 0, downloading: false, error: null }

export const useFonts = create<FontState>(() => ({
  fonts: [], system: COMMON, access: window.queryLocalFonts ? 'prompt' : 'unsupported', pinned: [], recent: [], loaded: new Set(),
  download: { ready: 0, total: 0, downloading: false, error: null },
}))

const userPath = (file: string) => `/userdata/${encodeURIComponent(`${DIR}/${file}`)}`
const uploaded = (file: string): Font => ({ family: file.replace(FONT_FILE, ''), source: 'uploaded', url: userPath(file) })

async function listUploaded(): Promise<Font[]> {
  const res = await api(`/userdata?dir=${encodeURIComponent(DIR)}`, { cache: 'no-store' })
  const files: string[] = res.ok ? await res.json() : []
  return files.filter((f) => FONT_FILE.test(f)).map(uploaded)
}

async function fetchLibrary(path = LIBRARY, init?: RequestInit): Promise<Library> {
  const res = await fetch(path, { cache: 'no-store', ...init })
  if (!res.ok) throw new Error(`${path}: ${res.status}`)
  return res.json()
}

let polling: ReturnType<typeof setTimeout> | null = null

/** Shows the fonts that are on disk and, while the rest download, checks back for new ones. */
function applyLibrary({ fonts, ...download }: Library) {
  const bundled = fonts.map((r): Font => ({ family: r.family, source: 'bundled', url: `/comfyreel/fonts/${encodeURIComponent(r.file)}`, label: lang === 'zh' ? r.zh : undefined, weight: r.weight }))
  useFonts.setState((s) => ({ fonts: [...s.fonts.filter((f) => f.source !== 'bundled'), ...bundled], download }))
  if (download.downloading && !polling) {
    polling = setTimeout(() => {
      polling = null
      void fetchLibrary().then(applyLibrary, () => applyLibrary({ fonts, ...download }))
    }, POLL_MS)
  }
}

let catalog: Promise<void> | null = null

export function loadCatalog() {
  catalog ??= Promise.all([listUploaded(), fetchLibrary().catch(() => NO_LIBRARY), readPref(PREFS, { pinned: [] as string[], recent: [] as string[] })])
    .then(([own, library, prefs]) => {
      useFonts.setState({ fonts: own, pinned: prefs.pinned, recent: prefs.recent })
      applyLibrary(library)
    })
    .catch((e) => { catalog = null; throw e })
  return catalog
}

export async function retryDownload() {
  applyLibrary(await fetchLibrary(`${LIBRARY}/download`, { method: 'POST' }))
}

const faces = new Map<string, Promise<void>>()

function loadFace(font: Font) {
  let face = faces.get(font.family)
  if (!face) {
    face = (async () => {
      const res = await (font.source === 'uploaded' ? api(font.url) : fetch(font.url))
      if (!res.ok) throw new Error(`font ${font.family}: ${res.status}`)
      document.fonts.add(await new FontFace(font.family, await res.arrayBuffer(), { weight: font.weight }).load())
      useFonts.setState((s) => ({ loaded: new Set(s.loaded).add(font.family) }))
    })().catch((e) => {
      faces.delete(font.family)
      console.warn(e)
    })
    faces.set(font.family, face)
  }
  return face
}

export async function loadFonts(families: (string | undefined)[]) {
  const wanted = families.filter((f): f is string => !!f)
  if (!wanted.length) return
  await loadCatalog()
  const { fonts } = useFonts.getState()
  await Promise.all([...new Set(wanted)].map((f) => {
    const font = fonts.find((x) => x.family === f)
    return font && loadFace(font)
  }))
}

export async function querySystem() {
  try {
    const data = await window.queryLocalFonts!()
    useFonts.setState({ system: [...new Set(data.map((d) => d.family))].sort((a, b) => a.localeCompare(b)), access: 'granted' })
  } catch {
    useFonts.setState({ access: 'denied' })
  }
}

export async function checkSystem() {
  if (useFonts.getState().access !== 'prompt') return
  const { state } = await navigator.permissions.query({ name: 'local-fonts' as PermissionName })
  if (state === 'granted') await querySystem()
  else if (state === 'denied') useFonts.setState({ access: 'denied' })
}

const savePrefs = () => {
  const { pinned, recent } = useFonts.getState()
  void writePref(PREFS, { pinned, recent })
}

export function togglePin(family: string) {
  useFonts.setState((s) => ({ pinned: s.pinned.includes(family) ? s.pinned.filter((f) => f !== family) : [...s.pinned, family] }))
  savePrefs()
}

export function markRecent(family: string) {
  useFonts.setState((s) => ({ recent: [family, ...s.recent.filter((f) => f !== family)].slice(0, RECENT_MAX) }))
  savePrefs()
}

export async function uploadFont(file: File) {
  const res = await api(`${userPath(file.name)}?overwrite=true&full_info=false`, { method: 'POST', body: file })
  if (!res.ok) throw new Error(`upload ${file.name} failed: ${res.status}`)
  const font = uploaded(file.name)
  useFonts.setState((s) => ({ fonts: [font, ...s.fonts.filter((f) => f.family !== font.family)] }))
  await loadFace(font)
  return font.family
}
