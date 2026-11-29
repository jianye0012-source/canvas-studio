import { toolPrompt } from './toolPrompts'

export const SCENES: Record<string, { edit: string; text?: string }> = {
  multi_camera_grid_9: {
    edit: 'Create a single image laid out as a 3x3 grid of nine panels showing this exact same scene, characters, costumes and lighting ' +
      'from nine different camera setups: wide establishing shot, medium shot, close-up, over-the-shoulder, low angle, high angle, side profile, back view, ' +
      'extreme close-up detail. Thin white gutters between panels. {p}',
    text: 'A 3x3 grid of nine film stills of the same scene from nine different camera angles and shot sizes, consistent characters and lighting, thin white gutters. {p}',
  },
  story_beat_grid_4: {
    edit: 'Create a single image laid out as a 2x2 grid of four sequential film stills that continue the story of this image: ' +
      'what happens next, beat by beat, same characters, costumes, location and lighting. Thin white gutters. {p}',
    text: 'A 2x2 grid of four sequential cinematic film stills telling a short story, consistent characters, thin white gutters. {p}',
  },
  character_face_turnaround_3view: {
    edit: 'Face turnaround of the person in this image as one picture with exactly three panels side by side in one row and thin white gutters: ' +
      'left panel front view, middle panel three-quarter view, right panel full side profile. Head and shoulders only, the same person with the same identity in every panel, ' +
      'plain white background. {p}',
    text: 'One picture with exactly three panels side by side in one row and thin white gutters, a face turnaround of one person: ' +
      'left panel front view, middle panel three-quarter view, right panel full side profile. Head and shoulders only, the same person in every panel, plain white background. {p}',
  },
  character_setting_sheet: {
    edit: 'Full character design sheet for the person in this image: main full-body pose, front/side/back views, facial expressions, ' +
      'costume details and props, with small labels, clean light background. {p}',
    text: 'Full character design sheet with main pose, turnaround views, expressions, costume and prop details, clean background: {p}',
  },
  scene_setting_sheet: {
    edit: 'Environment design sheet for the location in this image: main wide view, alternate angles, key detail callouts and a small top-down layout map, clean presentation. {p}',
    text: 'Environment design sheet with main wide view, alternate angles, detail callouts and a top-down map: {p}',
  },
  product_setting_sheet: {
    edit: 'Product design sheet for the object in this image: hero shot, front/side/back/top views, material and detail close-ups, clean white background. {p}',
    text: 'Product design sheet with hero shot, orthographic views and detail close-ups on white background: {p}',
  },
  continuous_storyboard_grid_25: {
    edit: 'Create a single image laid out as a 5x5 grid of twenty-five small sequential storyboard frames continuing the action of this image, ' +
      'same characters and location, varied shot sizes, thin white gutters. {p}',
    text: 'A 5x5 grid of twenty-five sequential storyboard frames, consistent characters, varied shot sizes, thin white gutters. {p}',
  },
  cinematic_lighting_correction: {
    edit: 'Regrade and relight this image like a high-end film still: motivated cinematic lighting, natural contrast, filmic color, keep composition, people and content unchanged. {p}',
    text: 'Cinematic film still with motivated lighting and filmic color: {p}',
  },
  character_turnaround_3view: {
    edit: 'Character turnaround sheet of the person in this image on a plain white background: full-body front view, side view and back view ' +
      'standing side by side, plus a large front portrait close-up of the face. Same face, hairstyle and outfit. {p}',
    text: 'Character turnaround sheet on plain white background: full-body front, side and back views plus a front face close-up: {p}',
  },
  frame_prediction_plus_3s: {
    edit: 'Output exactly ONE single full-frame image, not a sequence, not a grid, no panels: this same shot about three seconds later, ' +
      'following physically plausible motion of the people and objects. Every person appears only once; same camera framing, characters, costumes and lighting. {p}',
  },
  frame_prediction_minus_5s: {
    edit: 'Output exactly ONE single full-frame image, not a sequence, not a grid, no panels: this same shot about five seconds earlier, ' +
      'the plausible moment that led to it. Every person appears only once; same camera framing, characters, costumes and lighting. {p}',
  },
  portrait_texture_adjustment: {
    edit: 'Retouch this portrait for realistic high-end skin texture: natural pores, fine detail, remove plastic smoothing, keep identity, makeup, expression and lighting unchanged. {p}',
  },
  expression_sheet: {
    edit: 'Expression sheet of the person in this image: a 3x3 grid of head-and-shoulders portraits showing neutral, happy, laughing, sad, crying, ' +
      'angry, surprised, scared and thoughtful expressions. Same face, hairstyle and outfit, plain light background, thin white gutters. {p}',
  },
  focus_detail: {
    edit: 'Re-render this cropped region as a sharp, detailed, high resolution close-up shot of the same content, ' +
      'with natural detail and clean edges; keep composition, identity, colors and lighting. {p}',
  },
  storyboard: {
    edit: 'Turn this image into a cinematic storyboard sheet of 4 to 8 sequential panels telling a short 10 to 15 second story, ' +
      'same characters, costumes and location, varied shot sizes, panel numbers, thin white gutters. {p}',
    text: 'Cinematic storyboard sheet of 4 to 8 sequential panels telling a short 10 to 15 second story, ' +
      'consistent characters, varied shot sizes, panel numbers, thin white gutters. {p}',
  },
  blocking_storyboard: {
    edit: 'Hand-drawn director blocking storyboard of 4 to 6 panels based on this image: ' +
      'rough pencil sketches with arrows showing character movement and camera moves, short Chinese captions under each panel. {p}',
    text: 'Hand-drawn director blocking storyboard of 4 to 6 panels: ' +
      'rough pencil sketches with arrows showing character movement and camera moves, short Chinese captions under each panel. {p}',
  },
  scene_completion: {
    edit: 'Complete this picture into one full image: fill every blank, flat grey, black or missing area, empty corner and gap, and finish any subject or object ' +
      'cut off by the frame, with seamless natural content that continues the scene in the same style, perspective and lighting. ' +
      'Keep everything already visible exactly the same. {p}',
  },
  expression_adjustment: {
    edit: 'Change only the facial expression, keep identity, hairstyle, outfit, pose, background, lighting and composition exactly the same. {p}',
  },
}

export const GRID_SCENES = [
  'multi_camera_grid_9', 'story_beat_grid_4', 'character_face_turnaround_3view', 'character_setting_sheet', 'scene_setting_sheet',
  'product_setting_sheet', 'continuous_storyboard_grid_25', 'cinematic_lighting_correction', 'character_turnaround_3view',
  'frame_prediction_plus_3s', 'frame_prediction_minus_5s',
]

/** Id of a scene preset's prompt in the tool prompt store: `scene.<key>` on an image, `sceneText.<key>` from text. */
/** The scene completion prompt for a picture that is mostly transparent (a cut-out). */
export const CUTOUT_PROMPT_ID = 'scene.scene_completion.cutout'

export const scenePromptId = (scene: string, hasImage: boolean) => `${hasImage || !SCENES[scene].text ? 'scene' : 'sceneText'}.${scene}`

export function scenePrompt(scene: string, hasImage: boolean, extra: string): string {
  const s = SCENES[scene]
  const tpl = toolPrompt(scenePromptId(scene, hasImage), hasImage ? s.edit : s.text ?? s.edit)
  return tpl.replace('{p}', extra ? `Additional request: ${extra}` : '').trim()
}
