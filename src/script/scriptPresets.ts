import { t } from '../platform/i18n'
import { fill } from '../platform/prompt'
import brief from './prompts/preset.md?raw'

export interface ScriptPreset { id: string; shots: [number, number]; seconds: [number, number]; structure: string; style: string; notes: string; ratio: string }

export const SCRIPT_PRESETS: ScriptPreset[] = [
  {
    id: 'drama', shots: [10, 14], seconds: [60, 90],
    structure: 'hook in the first shot (a conflict or a shocking line), a quick setup, escalation with a reversal every two or three shots, a cliffhanger in the last shot',
    style: 'many close-ups and medium shots, high-contrast dramatic light',
    notes: 'Dialogue drives the story: nearly every shot has a line or a strong reaction.',
    ratio: '9:16',
  },
  {
    id: 'microfilm', shots: [12, 18], seconds: [120, 180],
    structure: 'three acts: setup (a quarter), confrontation with a midpoint turn (half), resolution (a quarter)',
    style: 'cinematic widescreen feel, motivated natural light, considered composition',
    notes: 'Give the protagonist a clear want and an arc; let quiet shots breathe.',
    ratio: '16:9',
  },
  {
    id: 'commercial', shots: [6, 8], seconds: [30, 40],
    structure: 'everyday problem, product reveal, benefit shown in use, emotional payoff, end card with product and slogan',
    style: 'clean premium commercial look, hero lighting on the product',
    notes: 'The product appears by shot 3 and again in the last shot, always looking identical; put it in props.',
    ratio: '16:9',
  },
  {
    id: 'trailer', shots: [10, 16], seconds: [60, 90],
    structure: 'world establishing, the protagonist, the inciting incident, a rising montage of action beats, title card, a final sting',
    style: 'epic trailer grade, teal and orange, strong silhouettes',
    notes: 'Short punchy shots, only a few iconic lines of dialogue, never reveal the ending.',
    ratio: '16:9',
  },
  {
    id: 'mv', shots: [8, 12], seconds: [60, 120],
    structure: 'intro mood, verse with story beats, chorus with performance and the strongest images, bridge with a twist, final chorus climax, outro',
    style: 'stylized colour palette, rhythmic camera movement',
    notes: 'Use the audio field for the music section of each shot; repeat two or three visual motifs.',
    ratio: '16:9',
  },
  {
    id: 'explainer', shots: [6, 10], seconds: [45, 75],
    structure: 'a hook question, context, three key points (one or two shots each), a one-line takeaway',
    style: 'clean illustrative look with one consistent palette',
    notes: 'The dialogue field holds the narration; visuals are concrete scenes and visual metaphors, no talking heads.',
    ratio: '16:9',
  },
  {
    id: 'travel', shots: [8, 12], seconds: [45, 90],
    structure: 'arrival establishing shot, details (food, streets, textures), people and activities, a golden-hour highlight, a reflective closing shot',
    style: 'warm natural light, handheld documentary feel',
    notes: 'First-person narration in dialogue, location ambience in audio.',
    ratio: '9:16',
  },
  {
    id: 'comedy', shots: [6, 10], seconds: [30, 60],
    structure: 'a normal situation, an odd element, two escalations, the punchline, a reaction button',
    style: 'bright even lighting, clear staging',
    notes: 'Give the punchline its own shot and cut to reaction close-ups.',
    ratio: '9:16',
  },
  {
    id: 'suspense', shots: [8, 12], seconds: [60, 90],
    structure: 'unsettling calm, a clue, slow build of dread, false relief, the scare or reveal, an ambiguous ending',
    style: 'low-key lighting, cold desaturated palette, deep shadows',
    notes: 'Let the audio field carry tension: silence, distant sounds, a sudden hit.',
    ratio: '16:9',
  },
  {
    id: 'anime', shots: [10, 14], seconds: [60, 90],
    structure: 'silhouette teaser, character introductions, team and world montage, rival clash, title logo, final hero pose',
    style: 'Japanese anime style, dynamic angles, speed lines',
    notes: 'Fast camera moves; every main character gets one signature shot.',
    ratio: '16:9',
  },
]

export const presetOf = (id?: string | null) => SCRIPT_PRESETS.find((p) => p.id === id)

export const presetName = (p: ScriptPreset) => t(`spreset.${p.id}`)

export const presetDesc = (p: ScriptPreset) => t(`spreset.${p.id}.desc`)

export const presetSpan = (p: ScriptPreset) => t('spreset.span', `${p.shots[0]}-${p.shots[1]}`, `${p.seconds[0]}-${p.seconds[1]}`)

export function presetBrief(p: ScriptPreset): string {
  return fill(brief, { name: presetName(p), shots: p.shots.join('-'), seconds: p.seconds.join('-'), structure: p.structure, style: p.style, notes: p.notes })
}