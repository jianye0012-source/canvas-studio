import { lastUse } from '../generation/lastUsed'
import { IMAGE_RATIOS, MODELS, modelsFor, ratioOf } from '../generation/models'

export interface AssetSetup { model: string; ratio: string; quality: string; resolution: string }

export const ASSET_RATIOS = IMAGE_RATIOS.filter((r) => ratioOf(r) >= 1.5)

export const assetModels = () => MODELS.filter((m) => m.kind === 'image')

export const assetMissing = (_id: string) => [] as string[]

const nearest = (list: string[], to: number) => list.reduce((a, b) => (Math.abs(ratioOf(b) - to) < Math.abs(ratioOf(a) - to) ? b : a))

export function assetSetup(model?: string): AssetSetup {
  const ids = assetModels().map((m) => m.id)
  const usual = modelsFor('image').find((m) => m.id === lastUse('image').model)?.id ?? modelsFor('image')[0]?.id ?? ''
  return { model: model ?? (ids.includes(usual) ? usual : ids[0] ?? ''), ratio: nearest(ASSET_RATIOS, 2), quality: 'standard', resolution: '2K' }
}

export const assetSettings = (s: AssetSetup) => ({ ratio: s.ratio, quality: s.quality, resolution: s.resolution, count: 1 })
