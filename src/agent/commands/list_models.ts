import { directionCatalog } from '../../direction/parse'
import { EMOTIONS } from '../../generation/generate'
import { VIDEO_RESOLUTIONS } from '../../generation/defaults'
import { CAMERA_PROMPTS, COUNTS, IMAGE_RATIOS, modelsFor, QUALITIES, RESOLUTIONS, VIDEO_COUNTS, VIDEO_DURATIONS, VIDEO_MODES, VIDEO_RATIOS, VOICES } from '../../generation/models'

export default () => ({
  image: {
    models: modelsFor('image').map((m) => ({ id: m.id, label: m.label, desc: m.desc })),
    ratios: IMAGE_RATIOS,
    qualities: QUALITIES,
    resolutions: RESOLUTIONS,
    counts: COUNTS,
  },
  video: {
    models: modelsFor('video').map((m) => ({ id: m.id, label: m.label, desc: m.desc })),
    ratios: VIDEO_RATIOS,
    qualities: ['fast', 'standard'],
    resolutions: VIDEO_RESOLUTIONS,
    durations: VIDEO_DURATIONS,
    cameras: Object.keys(CAMERA_PROMPTS).filter(Boolean),
    modes: VIDEO_MODES,
    counts: VIDEO_COUNTS,
    note: 'mode long plans a 60-300 s duration as 15 s shots and edits them into one video; ' +
      'mode keyframes passes through the linked images at their settings.keyframes times (first/last-frame takes joined into one clip); ' +
      'settings.shots writes a multi-shot list into one video; count makes several separate takes; ' +
      'settings cameras is a list of up to 6 camera keys, written in the prompt as {{CameraPreset 1}}, {{CameraPreset 2}} where each move happens ' +
      '(prepended when the prompt has no token); cameras and effect exclude each other',
  },
  direction: directionCatalog(),
  audio: {
    models: modelsFor('audio').map((m) => ({ id: m.id, label: m.label, desc: m.desc })),
    voices: VOICES,
    emotions: EMOTIONS,
    note: 'kokoro speaks the prompt; cosyvoice and index-tts clone a connected audio and take settings emotion (one of emotions) ' +
      'with intensity 0-1 and stability 0-1; cosyvoice also speaks fillers written as (laughs), (sighs), (breath); ' +
      'ace-step makes music; stable-audio makes sound effects',
  },
})
