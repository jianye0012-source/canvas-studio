import { t } from '../platform/i18n'
import { materialName, materialOf } from '../generation/materials'
import { CAMERA_FIELDS, gearLabel } from './camera'
import { CATEGORIES, hasCategory, type Category, type Direction, type Palette } from './direction'

export const categoryLabel = (c: Category) => t(`dir.cat.${c}`)

export const paletteName = (p: Palette) => p.name || (p.id ? t(`dir.palette.${p.id}`) : t('dir.palette.custom'))

export function valueLabel(d: Direction, c: Category): string {
  if (!hasCategory(d, c)) return ''
  if (c === 'style') {
    const m = materialOf(d.style)
    return [m && materialName(m), d.lighting && t(`dir.lighting.${d.lighting}`), d.styling && t(`dir.styling.${d.styling}`)].filter(Boolean).join(' · ')
  }
  if (c === 'palette') return paletteName(d.palette!)
  if (c === 'composition') return t(`dir.comp.${d.composition}`)
  if (c === 'rhythm') return t(`dir.rhythm.${d.rhythm}`)
  return CAMERA_FIELDS.flatMap((f) => (d.camera?.[f] === undefined ? [] : [gearLabel(f, d.camera[f]!)])).join(' · ')
}

export function lookName(d: Direction): string {
  const set = CATEGORIES.filter((c) => hasCategory(d, c))
  if (!set.length) return t('look.empty')
  if (set.length === 1) return t('look.nodeName', categoryLabel(set[0]), valueLabel(d, set[0]))
  return t('look.nodeNameMany', set.map((c) => valueLabel(d, c)).join(' / '))
}
