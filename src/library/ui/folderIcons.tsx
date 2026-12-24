import { useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { stroke } from '../../ui/icons'

const PATHS: Record<string, ReactNode> = {
  cloud: <path d="M6 15.5h8.5a3 3 0 00.4-6A4.5 4.5 0 006.3 8 3.8 3.8 0 006 15.5z" />,
  soccer: <><circle cx="10" cy="10" r="7" /><path d="M10 6.5l3 2.2-1.1 3.5H8.1L7 8.7zM10 3v3.5M13 8.7l3.6-1M11.9 12.2l2 3M8.1 12.2l-2 3M7 8.7l-3.6-1" /></>,
  'car-1': <><path d="M3 13.5v-3l2-4.5h10l2 4.5v3z" /><path d="M3 10.5h14" /><circle cx="6.5" cy="14.5" r="1.5" /><circle cx="13.5" cy="14.5" r="1.5" /></>,
  'people-id-card': <><rect x="2.5" y="4.5" width="15" height="11" rx="1.5" /><circle cx="7.5" cy="9" r="1.8" /><path d="M4.8 13.2a2.8 2.8 0 015.4 0M12 8h3.5M12 11h3.5" /></>,
  coins: <><ellipse cx="10" cy="5.5" rx="5" ry="2" /><path d="M5 5.5v4.5c0 1.1 2.2 2 5 2s5-.9 5-2V5.5M5 10v4.5c0 1.1 2.2 2 5 2s5-.9 5-2V10" /></>,
  airplane: <path d="M10 2.5c.8 0 1.2.8 1.2 1.8v3.6l5.3 3.2v1.6l-5.3-1.6v3.2l1.8 1.4v1.3L10 16.3 7 17v-1.3l1.8-1.4v-3.2l-5.3 1.6v-1.6l5.3-3.2V4.3c0-1 .4-1.8 1.2-1.8z" />,
  'clapboard-wide': <><rect x="2.5" y="8" width="15" height="8.5" rx="1" /><path d="M2.5 8l1.2-4.5 13.8 0L16.3 8M7 3.5L5.8 8M11.5 3.5L10.3 8M16 3.5L14.8 8" /></>,
  ticket: <><path d="M2.5 6h15v2.5a1.5 1.5 0 000 3V14h-15v-2.5a1.5 1.5 0 000-3z" /><path d="M12.5 6v8" strokeDasharray="1.5 1.5" /></>,
  cookies: <><circle cx="10" cy="10" r="7" /><circle cx="7.5" cy="8" r=".6" /><circle cx="12" cy="7.5" r=".6" /><circle cx="11.5" cy="12" r=".6" /><circle cx="7.5" cy="12.5" r=".6" /></>,
  'fire-2': <path d="M10 17.5a5 5 0 005-5c0-3.5-3-5-3-8.5-2.5 1.5-3 3.5-2.7 5.5C8 8.5 7.5 7.5 7.5 6 6 7.5 5 9.8 5 12.5a5 5 0 005 5z" />,
  maintenance: <path d="M12.5 3a3.8 3.8 0 00-3.6 5L3.5 13.4a1.6 1.6 0 002.3 2.3L11.2 10.3a3.8 3.8 0 005-3.6l-2.3 2.3-2.2-.6-.6-2.2z" />,
  'paint-brush': <><path d="M16.5 3.5l-7 7" /><path d="M9.5 10.5c-1.8-.4-3.5.6-3.8 2.5-.3 1.5-1 2.5-2.2 3 3 .8 6.3-.3 6.8-3.3z" /><path d="M14 2.5l3.5 3.5" /></>,
  colors: <><circle cx="10" cy="10" r="7" /><circle cx="7" cy="8" r="1" /><circle cx="10.5" cy="6" r="1" /><circle cx="13.5" cy="9" r="1" /><path d="M10 17a2 2 0 010-4h1.5" /></>,
  popcorn: <><path d="M5 8l1.5 9h7L15 8z" /><path d="M8.5 8l.5 9M11.5 8l-.5 9" /><path d="M5 8a2 2 0 011-3.5 2.2 2.2 0 014-1 2.2 2.2 0 014 1A2 2 0 0115 8" /></>,
  'studio-display': <><rect x="2.5" y="3.5" width="15" height="10" rx="1.2" /><path d="M8 13.5l-.8 3h5.6l-.8-3M6 16.5h8" /></>,
  school: <><path d="M10 3.5l7.5 4-7.5 4-7.5-4z" /><path d="M5.5 9.2v4c1.3 1.3 2.8 2 4.5 2s3.2-.7 4.5-2v-4M17.5 7.5v5" /></>,
  'newspaper-2': <><path d="M4.5 4.5h10v11h-10a1.5 1.5 0 01-1.5-1.5V7h1.5" /><path d="M14.5 7.5h2.5V14a1.5 1.5 0 01-1.5 1.5M7 7.5h5M7 10.5h5M7 13h3" /></>,
  'camera-4': <><path d="M2.5 7a1.5 1.5 0 011.5-1.5h2l1.3-2h5.4l1.3 2h2A1.5 1.5 0 0117.5 7v7.5A1.5 1.5 0 0116 16H4a1.5 1.5 0 01-1.5-1.5z" /><circle cx="10" cy="10.5" r="3" /></>,
  notebook: <><rect x="4.5" y="2.5" width="11" height="15" rx="1.5" /><path d="M3 6h3M3 10h3M3 14h3M9 6.5h4" /></>,
  'goblin-2': (
    <>
      <path d="M5 8.5a5 5 0 0110 0v3a5 5 0 01-10 0z" /><path d="M5 9L2 6.5l3.3.5M15 9l3-2.5-3.3.5" />
      <circle cx="8" cy="10" r=".7" /><circle cx="12" cy="10" r=".7" /><path d="M8.5 13.5h3" />
    </>
  ),
  gamecontroller: (
    <>
      <path d="M6 6.5h8a3.5 3.5 0 013.4 4.3l-.8 3.4a1.8 1.8 0 01-3 .8L12 13.5H8L6.4 15a1.8 1.8 0 01-3-.8l-.8-3.4A3.5 3.5 0 016 6.5z" />
      <path d="M6.5 9v3M5 10.5h3" /><circle cx="13" cy="9.5" r=".6" /><circle cx="14.5" cy="11.2" r=".6" />
    </>
  ),
  'brain-1': (
    <>
      <path d="M10 4.5a2.5 2.5 0 00-4.5-1A2.5 2.5 0 003.5 7.5a2.7 2.7 0 00.5 4.8A2.7 2.7 0 007 16.5a2.3 2.3 0 003 .5z" />
      <path d="M10 4.5a2.5 2.5 0 014.5-1 2.5 2.5 0 012 4 2.7 2.7 0 01-.5 4.8 2.7 2.7 0 01-3 4.2 2.3 2.3 0 01-3 .5V4.5" />
    </>
  ),
  'ghost-2': <><path d="M4.5 9a5.5 5.5 0 0111 0v8l-1.8-1.3-1.8 1.3-1.9-1.3-1.9 1.3-1.8-1.3-1.8 1.3z" /><circle cx="8" cy="9" r=".8" /><circle cx="12" cy="9" r=".8" /></>,
  'bag-2': <><path d="M4 7h12l-1 10H5z" /><path d="M7 9V6a3 3 0 016 0v3" /></>,
}

const FOLDER_ICONS = Object.keys(PATHS)

const isFolderIcon = (key: string | undefined): key is string => !!key && key in PATHS

const FolderIcon =({ name, size }: { name: string; size: number }) => stroke(size, PATHS[name])

export function FolderIconPicker({ value, onApply }: { value: string | null; onApply: (key: string | null) => void }) {
  const [pick, setPick] = useState(value)
  return (
    <div className="cr-asset-icons">
      <div className="cr-asset-icons-preview"><FolderGlyph icon={pick ?? undefined} size={102} /></div>
      <b>{t('massets.iconTitle')}</b>
      <div className="cr-asset-icons-grid">
        {FOLDER_ICONS.map((key) => (
          <button key={key} aria-label={key} aria-pressed={pick === key} className={pick === key ? 'is-on' : ''} onClick={() => setPick(pick === key ? null : key)}>
            <FolderIcon name={key} size={20} />
          </button>
        ))}
      </div>
      <footer>
        <button disabled={value == null && pick == null} onClick={() => { setPick(null); onApply(null) }}>{t('massets.iconClear')}</button>
        <button className="is-primary" onClick={() => onApply(pick)}>{t('massets.apply')}</button>
      </footer>
    </div>
  )
}

export function FolderGlyph({ icon, size }: { icon?: string; size: number }) {
  return (
    <span className="cr-asset-glyph" style={{ width: size, height: size }}>
      <svg width={size * 0.92} height={size * 0.92} viewBox="0 0 20 20" aria-hidden>
        <path d="M2.5 5.5A1.5 1.5 0 014 4h4l1.5 1.8H16a1.5 1.5 0 011.5 1.5v7.7A1.5 1.5 0 0116 16.5H4A1.5 1.5 0 012.5 15z" fill="currentColor" />
      </svg>
      {isFolderIcon(icon) && <i><FolderIcon name={icon} size={Math.round(size <= 48 ? size * 0.4 : size / 3)} /></i>}
    </span>
  )
}
