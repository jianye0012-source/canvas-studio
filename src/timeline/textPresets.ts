import type { TextAnimation, TextStyle } from './model'

export type PresetGroup = 'subtitle' | 'title' | 'callout'

export interface TextPreset { id: string; group: PresetGroup; style: Partial<TextStyle>; animation?: Exclude<TextAnimation, 'none'> }

export const PRESET_GROUPS: PresetGroup[] = ['subtitle', 'title', 'callout']

const LOOK_RESET: Partial<TextStyle> = {
  fontFamily: undefined, fontWeight: 600, color: '#FFFFFF', strokeColor: '#000000', strokeWidth: 0, background: '#000000', backgroundOpacity: 0,
  letterSpacing: 0, radius: 0, blur: 0, highlight: false, highlightColor: '#FFFFFF', highlightBackground: '#000000',
}

const CENTRED = { x: 50, y: 50, width: 80 }
const BOX = { backgroundOpacity: 100 }

const preset = (id: string, group: PresetGroup, style: Partial<TextStyle>, animation?: TextPreset['animation']): TextPreset => ({ id, group, style, animation })

export const TEXT_PRESETS: TextPreset[] = [
  preset('plain', 'subtitle', {}),
  preset('outlined', 'subtitle', { strokeWidth: 4 }),
  preset('captionBox', 'subtitle', { fontWeight: 500, backgroundOpacity: 60, radius: 8 }),
  preset('festivalSerif', 'subtitle', { fontFamily: 'Noto Serif SC', fontWeight: 500, color: '#FFF4DC' }),
  preset('wordByWord', 'subtitle', { fontWeight: 700, strokeWidth: 3, highlight: true, highlightColor: '#111111', highlightBackground: '#FFD84D' }),
  preset('cinemaSerif', 'title', { ...CENTRED, fontFamily: 'Noto Serif SC', fontSize: 120, letterSpacing: 12 }, 'blur-in'),
  preset('posterBold', 'title', { ...CENTRED, fontFamily: 'Smiley Sans', fontWeight: 400, fontSize: 150, letterSpacing: 2, width: 86 }, 'zoom-in'),
  preset('brushStroke', 'title', { ...CENTRED, fontFamily: 'Ma Shan Zheng', fontWeight: 400, fontSize: 160, color: '#F5F0E6', y: 48 }, 'wipe-in'),
  preset('neonSign', 'title', { ...CENTRED, fontFamily: 'ZCOOL QingKe HuangYou', fontWeight: 400, fontSize: 130, color: '#7CF9FF', strokeColor: '#0A3D62', strokeWidth: 3 }, 'pulse'),
  preset('notebook', 'title', { ...CENTRED, fontFamily: 'LXGW WenKai Lite', fontWeight: 400, fontSize: 110 }, 'fade'),
  preset('nameStrap', 'callout', { fontSize: 44, backgroundOpacity: 70, x: 26, y: 82, width: 40 }, 'slide-right'),
  preset('stickyLabel', 'callout', { ...BOX, fontSize: 40, fontWeight: 700, color: '#111111', background: '#FFD84D', radius: 6, x: 50, y: 18, width: 60 }, 'spring-up'),
  preset('speechBubble', 'callout', { ...BOX, fontFamily: 'ZCOOL KuaiLe', fontWeight: 400, fontSize: 48, color: '#222222', background: '#FFFFFF', radius: 40, width: 50 }, 'spring-up'),
  preset('alertBanner', 'callout', { ...BOX, fontSize: 52, fontWeight: 900, background: '#E53935', radius: 4, letterSpacing: 2, x: 50, y: 14, width: 70 }, 'pulse'),
]

export const presetOf = (id?: string) => TEXT_PRESETS.find((p) => p.id === id)

export const presetStyle = (p: TextPreset): Partial<TextStyle> => ({ ...LOOK_RESET, ...p.style, presetId: p.id })
