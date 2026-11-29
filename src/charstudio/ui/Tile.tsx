import type { StyleKind } from '../styling'

const hue = (key: string) => Array.from(key).reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)

const GLYPHS: Record<StyleKind, string> = {
  hair: 'M12 34c0-14 6-24 18-24s18 10 18 24v14h-6V32c0-6-4-10-12-10s-12 4-12 10v16h-6z',
  makeup: 'M14 32c4-6 10-8 16-5 6-3 12-1 16 5-4 6-10 9-16 9s-12-3-16-9zm4 0c4 3 8 4 12 4s8-1 12-4',
  outfit: 'M22 12l8 6 8-6 10 6-4 10-5-2v24H21V26l-5 2-4-10z',
}

export function Tile({ kind, id, label, active, onClick }: { kind: StyleKind; id: string; label: string; active: boolean; onClick: () => void }) {
  const h = hue(id)
  return (
    <button className={`cr-cs-tile${kind === 'outfit' ? ' is-tall' : ''}${active ? ' is-active' : ''}`} aria-pressed={active} title={label} onClick={onClick}>
      <span style={{ background: `linear-gradient(150deg, hsl(${h} 38% 34%), hsl(${(h + 40) % 360} 30% 18%))` }}>
        <svg viewBox="0 0 60 60" aria-hidden><path d={GLYPHS[kind]} /></svg>
      </span>
      <small>{label}</small>
    </button>
  )
}
