/** Pose / costume / portrait reference photos (ai-pose-gallery-zh), served by the backend's gallery routes. */

export type GalleryTag = 'pose' | 'costume' | 'portrait'

export interface GalleryItem {
  id: string
  tag: GalleryTag
  name: string
  category: string
  angle?: string
  keywords: string
  thumb: string
  image: string
  sensitive: boolean
}

interface PoseRow { id: string; 体系: string; 分类: string; 姿势名称: string; 角度: string; 缩略图: string; 原图: string; 检索: string }
interface CostumeRow { id: string; 分类: string; 服装名称: string; 缩略图: string; 原图: string; 检索: string }
interface PortraitRow { id: string; 分区: string; 发长: string; 标题: string; 缩略图: string; 原图: string; 检索: string }

const SENSITIVE_POSE_GROUPS = new Set(['全身单人・性感系', '双人缠绵'])
const SENSITIVE_COSTUME_CATEGORIES = new Set(['内衣・睡衣', '性感穿搭'])

const path = (rel: string) => `/${rel}`

async function fetchRows<T>(file: string): Promise<T[]> {
  const res = await fetch(`/data/${file}`, { cache: 'force-cache' })
  if (!res.ok) throw new Error(`${file} failed: ${res.status}`)
  return res.json() as Promise<T[]>
}

let cache: Promise<GalleryItem[]> | null = null

export function loadGallery(): Promise<GalleryItem[]> {
  if (!cache) cache = build().catch((e) => { cache = null; throw e })
  return cache
}

async function build(): Promise<GalleryItem[]> {
  const [pose, costume, shisei, portrait] = await Promise.all([
    fetchRows<PoseRow>('pose-zh.json').catch(() => []),
    fetchRows<CostumeRow>('costume-zh.json').catch(() => []),
    fetchRows<CostumeRow>('costume-shisei-zh.json').catch(() => []),
    fetchRows<PortraitRow>('portrait-zh.json').catch(() => []),
  ])
  const items: GalleryItem[] = []
  for (const r of pose) {
    items.push({ id: r.id, tag: 'pose', name: r.姿势名称, category: r.分类, angle: r.角度, keywords: r.检索, thumb: path(r.缩略图), image: path(r.原图), sensitive: SENSITIVE_POSE_GROUPS.has(r.体系) })
  }
  for (const r of costume) {
    items.push({ id: r.id, tag: 'costume', name: r.服装名称, category: r.分类, keywords: r.检索, thumb: path(r.缩略图), image: path(r.原图), sensitive: SENSITIVE_COSTUME_CATEGORIES.has(r.分类) })
  }
  for (const r of shisei) {
    items.push({ id: r.id, tag: 'costume', name: r.服装名称, category: '传统服饰', keywords: r.检索, thumb: path(r.缩略图), image: path(r.原图), sensitive: false })
  }
  for (const r of portrait) {
    items.push({ id: r.id, tag: 'portrait', name: r.标题, category: r.分区, angle: r.发长, keywords: r.检索, thumb: path(r.缩略图), image: path(r.原图), sensitive: false })
  }
  return items
}

export const categoriesOf = (items: GalleryItem[], tag: GalleryTag): string[] => [...new Set(items.filter((i) => i.tag === tag).map((i) => i.category))]

/** Whether a gallery tag can include sensitive photos (and so needs the "show sensitive" toggle). */
export const hasSensitive = (tag: GalleryTag): boolean => tag !== 'portrait'
