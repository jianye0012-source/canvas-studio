import { t } from '../platform/i18n'
import { uuid } from '../platform/id'
import { dbToGain, round, type TextItem } from './model'
import { safeName, tracksOf, uniqueSources, type Item, type Project } from './nle'
import type { ZipEntry } from './zip'

const us = (sec: number) => Math.max(0, Math.round(sec * 1e6))
const guid = () => uuid().toUpperCase()
const range = (start: number, duration: number) => ({ start: us(start), duration: us(duration) })
const rgb = (hex: string) => [1, 3, 5].map((i) => round(parseInt(hex.slice(i, i + 2), 16) / 255))

const clip = (scale: number, x: number, y: number) => ({ alpha: 1, flip: { horizontal: false, vertical: false }, rotation: 0, scale: { x: scale, y: scale }, transform: { x: round(x), y: round(y) } })

const segmentBase = (id: string, material: string, target: { start: number; duration: number }, render: number, visible = true) => ({
  id, material_id: material, target_timerange: target, render_index: render, track_render_index: render, track_attribute: 0, visible, reverse: false,
  common_keyframes: [], keyframe_refs: [], enable_adjust: true, enable_color_curves: true, enable_color_wheels: true, enable_lut: true,
  enable_color_correct_adjust: false, enable_color_match_adjust: false, enable_smart_color_adjust: false,
})

function mediaSegment(item: Item, p: Project, materials: Map<string, string>, speeds: object[], fades: object[], render: number) {
  const speed = { id: guid(), type: 'speed', mode: 0, speed: item.speed, curve_speed: null }
  speeds.push(speed)
  const faded = item.fadeIn > 0 || item.fadeOut > 0
  const fade = { id: guid(), type: 'audio_fade', fade_type: 0, fade_in_duration: us(item.fadeIn), fade_out_duration: us(item.fadeOut) }
  if (faded) fades.push(fade)
  const gain = dbToGain(item.decibel) * (item.type === 'video' ? p.videoVolume : p.audioVolume)
  const m = item.transform
  const visual = item.type === 'video'
    ? {
      clip: m ? clip(m[0][0], m[0][0] - 1 + (2 * m[0][2]) / p.width, -(m[1][1] - 1 + (2 * m[1][2]) / p.height)) : clip(1, 0, 0),
      uniform_scale: { on: true, value: 1 },
      hdr_settings: { intensity: 1, mode: 1, nits: 1000 },
    }
    : { clip: null, uniform_scale: null, hdr_settings: null }
  return {
    ...segmentBase(guid(), materials.get(`${item.type}:${item.src}`)!, range(item.startTime, item.endTime - item.startTime), render, !item.trackHidden),
    source_timerange: range(item.startPosition, item.endPosition - item.startPosition), speed: item.speed, volume: round(gain), last_nonzero_volume: 1,
    extra_material_refs: [speed.id, ...(faded ? [fade.id] : [])], is_tone_modify: false, ...visual,
  }
}

function textMaterial(x: TextItem) {
  const s = x.style
  const fill = { alpha: 1, content: { render_type: 'solid', solid: { alpha: 1, color: rgb(s.color) } } }
  const content = {
    text: x.text,
    styles: [{ fill, range: [0, Array.from(x.text).length], size: round(s.fontSize / 7), bold: s.fontWeight >= 600, italic: false, underline: false }],
  }
  return {
    id: guid(), type: 'text', content: JSON.stringify(content), alignment: 1, typesetting: 0, letter_spacing: 0, line_spacing: 0.02, line_feed: 1,
    line_max_width: round(s.width / 100), force_apply_line_max_width: false, check_flag: 7, global_alpha: 1,
  }
}

const textTracks = (texts: TextItem[]) => [...new Set(texts.map((x) => x.track))].sort((a, b) => a - b).map((track) => texts.filter((x) => x.track === track).sort((a, b) => a.startTime - b.startTime))

function jianyingDraft(full: Project, paths: Map<string, string>) {
  // a 剪映 video segment plays its own sound, so the clips' sound is not repeated on audio tracks
  const p = { ...full, audioItems: full.audioItems.filter((x) => !x.embedded) }
  const videos: object[] = []
  const audios: object[] = []
  const speeds: object[] = []
  const fades: object[] = []
  const texts: object[] = []
  const materials = new Map<string, string>()
  for (const item of [...p.videoItems, ...p.audioItems]) {
    const key = `${item.type}:${item.src}`
    if (materials.has(key)) continue
    const id = guid()
    materials.set(key, id)
    const path = paths.get(item.src)!
    if (item.type === 'video') {
      videos.push({
        id, type: 'video', path, material_name: item.name, duration: us(item.sourceDuration), width: item.width, height: item.height,
        category_name: 'local', check_flag: 63487, crop_ratio: 'free', crop_scale: 1,
        crop: { upper_left_x: 0, upper_left_y: 0, upper_right_x: 1, upper_right_y: 0, lower_left_x: 0, lower_left_y: 1, lower_right_x: 1, lower_right_y: 1 },
        local_material_id: '', media_path: '',
      })
    } else {
      audios.push({
        id, type: 'extract_music', path, name: item.name, duration: us(item.sourceDuration),
        category_name: 'local', check_flag: 1, local_material_id: id, music_id: id, wave_points: [],
      })
    }
  }
  const video = tracksOf(p.videoItems).map((track, i) => ({
    id: guid(), type: 'video', attribute: 0, flag: 0, is_default_name: true, name: '', segments: track.map((item) => mediaSegment(item, p, materials, speeds, fades, i)),
  }))
  const audio = tracksOf(p.audioItems).map((track) => ({
    id: guid(), type: 'audio', attribute: 0, flag: 0, is_default_name: true, name: '', segments: track.map((item) => mediaSegment(item, p, materials, speeds, fades, 0)),
  }))
  const text = textTracks(p.texts).map((track, i) => ({
    id: guid(), type: 'text', attribute: 0, flag: 0, is_default_name: true, name: '', segments: track.map((x) => {
      const m = textMaterial(x)
      texts.push(m)
      return {
        ...segmentBase(guid(), m.id, range(x.startTime, x.endTime - x.startTime), 15000 + i),
        source_timerange: null, speed: 1, volume: 1, extra_material_refs: [],
        clip: clip(round((x.style.scale ?? 100) / 100), x.style.x / 50 - 1, 1 - x.style.y / 50),
        uniform_scale: { on: true, value: 1 },
      }
    }),
  }))
  const platform = { app_id: 3704, app_source: 'lv', app_version: '5.9.0', os: 'windows' }
  return {
    id: guid(), name: p.name, duration: us(p.duration), fps: p.fps, version: 360000, new_version: '110.0.0', source: 'default', color_space: 0,
    canvas_config: { width: p.width, height: p.height, ratio: 'original' }, platform, last_modified_platform: platform,
    config: { maintrack_adsorb: true, video_mute: false, subtitle_sync: true, lyrics_sync: true, material_save_mode: 0, attachment_info: [] },
    keyframes: { adjusts: [], audios: [], effects: [], filters: [], handwrites: [], stickers: [], texts: [], videos: [] },
    keyframe_graph_list: [], relationships: [], free_render_index_mode_on: false, render_index_track_mode_on: false, create_time: 0, update_time: 0,
    materials: {
      videos, audios, texts, speeds, canvases: [], transitions: [], material_animations: [], sound_channel_mappings: [], audio_fades: fades, effects: [], video_effects: [],
      beats: [], stickers: [], text_templates: [], placeholders: [], masks: [], images: [], tail_leaders: [], audio_effects: [], drafts: [], flowers: [], handwrites: [],
    },
    tracks: [...video, ...audio, ...text],
  }
}

export function jianyingEntries(p: Project, paths: Map<string, string>): ZipEntry[] {
  const draft = jianyingDraft(p, paths)
  const now = Date.now() * 1000
  const meta = {
    draft_id: guid(), draft_name: safeName(p.name), draft_fold_path: '', draft_root_path: '', draft_removable_storage_device: '', draft_cover: '',
    tm_draft_create: now, tm_draft_modified: now, tm_duration: draft.duration, draft_timeline_materials_size_: 0,
    draft_materials: [
      {
        type: 0,
        value: uniqueSources(p).map((x) => ({
          id: guid(), file_Path: paths.get(x.src), extra_info: x.name, metetype: x.type === 'video' ? 'video' : 'music',
          duration: us(x.sourceDuration), width: x.width, height: x.height, create_time: Math.floor(now / 1e6), import_time: Math.floor(now / 1e6),
        })),
      },
      ...[1, 2, 3, 6, 7, 8].map((type) => ({ type, value: [] })),
    ],
  }
  const manifest = {
    generatedBy: 'comfyreel',
    assets: uniqueSources(p).map((x, index) => ({ index, type: x.type, name: x.name, src: x.src, packedPath: paths.get(x.src), note: t('nle.jianyingAssetPacked') })),
  }
  const readme = [
    t('nle.jianyingReadmeTitle'),
    '',
    t('nle.jianyingReadmeIntro'),
    t('nle.jianyingReadmePacked'),
    t('nle.jianyingReadmeUsage'),
    t('nle.jianyingReadmeCompat'),
    t('nle.jianyingReadmeRelink'),
    '',
    // in both languages whatever the interface language: the package may be handed on
    '- Transitions are not carried into the 剪映 draft; add them in 剪映.',
    '- 转场不会带进剪映草稿，请在剪映里添加。',
    '',
  ]
  return [
    { path: 'draft_content.json', data: JSON.stringify(draft) },
    { path: 'draft_meta_info.json', data: JSON.stringify(meta) },
    { path: 'asset_manifest.json', data: JSON.stringify(manifest, null, 2) },
    { path: 'README.md', data: readme.join('\n') },
  ]
}
