import { t } from '../platform/i18n'
import { VIEW_IDS, VIEW_PROMPTS } from '../library/subjectViews'
import * as P from '../tools/image/prompts'
import { CUTOUT_PROMPT_ID, scenePromptId, SCENES } from './scenes'
import { FINAL_NOTE } from './videoModes'
import { TITLE_ONLY } from '../opening/opening'
import { AREA_PROMPT, H3_PROMPT, WHOLE_PROMPT } from '../tools/video/clipEdit/prompts'
import { FIRST_FRAME_PROMPT } from '../tools/video/firstFrame/op'
import { MODIFY_PROMPT } from '../tools/video/subjectVace'
import { RESHOOT_PROMPT } from '../tools/video/videoEdit'
import { COMPOSE_GUIDE } from '../script/compose'
import { SHEETS, STORYBOARD_GUIDE } from '../script/script'

/** A fixed prompt a tool sends, as listed in the Custom workflows dialog. `tool` is the route id of the row it shows under. */
export interface PromptEntry { id: string; tool: string; label: string; builtin: string }

const one = (id: string, builtin: string, label = '', tool = id): PromptEntry => ({ id, tool, label, builtin })

export function toolPromptList(): PromptEntry[] {
  const scenes = Object.entries(SCENES).flatMap(([key, s]) => [
    { id: scenePromptId(key, true), tool: 'scene', label: t(`scene.${key}`), builtin: s.edit },
    ...(s.text ? [{ id: scenePromptId(key, false), tool: 'sceneText', label: t(`scene.${key}`), builtin: s.text }] : []),
    ...(key === 'scene_completion' ? [{ id: CUTOUT_PROMPT_ID, tool: 'scene', label: t('toolPrompt.cutout', t(`scene.${key}`)), builtin: P.CUTOUT_BACKDROP_PROMPT }] : []),
  ])
  return [
    one('inpaint', P.INPAINT_PROMPT),
    one('eraseQwen', P.ERASE_PROMPT, t('toolPrompt.anyObject')),
    one('eraseQwen.target', P.ERASE_TARGET_PROMPT, t('toolPrompt.namedObject'), 'eraseQwen'),
    one('eraseQwen.traces', P.ERASE_TRACES_PROMPT, t('toolPrompt.layerBackground'), 'eraseQwen'),
    one('relight', P.RELIGHT_PROMPT, t('toolPrompt.noReference')),
    one('relight.ref', P.RELIGHT_REF_PROMPT, t('toolPrompt.withReference'), 'relight'),
    one('mood', t('p2.mood.main'), t('toolPrompt.moodMain')),
    one('mood.face', t('p2.mood.prompt'), t('toolPrompt.moodFace'), 'mood'),
    one('mockup', P.MOCKUP_PROMPT),
    one('text', P.REPLACE_TEXT_PROMPT),
    one('panorama', P.PANORAMA_IMAGE_PROMPT),
    one('panoramaText', P.PANORAMA_PROMPT),
    one('directorRender', t('d3g.renderPrompt'), t('toolPrompt.directorLoose')),
    one('directorRender.precise', t('d3g.renderPromptPrecise'), t('toolPrompt.directorPrecise'), 'directorRender'),
    one('final', FINAL_NOTE, t('toolPrompt.finalNote')),
    one('titleCard', TITLE_ONLY, t('toolPrompt.titleOnly')),
    one('subjectModify', MODIFY_PROMPT, t('toolPrompt.modifyNote')),
    one('clipEdit.area', AREA_PROMPT, t('toolPrompt.clipEditArea'), 'subjectModify'),
    one('clipEdit.h3', H3_PROMPT, t('toolPrompt.clipEditH3'), 'subjectModify'),
    one('clipEdit.whole', WHOLE_PROMPT, t('toolPrompt.clipEditWhole'), 'subjectModify'),
    one('firstFrame', FIRST_FRAME_PROMPT, t('toolPrompt.firstFrame')),
    one('reshoot', RESHOOT_PROMPT, t('toolPrompt.reshootNote')),
    ...scenes,
    ...VIEW_IDS.map((v) => one(`views.${v}`, VIEW_PROMPTS[v], t(`subj.viewName.${v}`), 'subjectViews')),
    one('script.storyboard', STORYBOARD_GUIDE, t('toolPrompt.storyboard'), 'script'),
    one('script.compose', COMPOSE_GUIDE, t('toolPrompt.compose'), 'script'),
    ...(['character', 'scene', 'prop'] as const).map((k) => one(`script.sheet.${k}`, SHEETS[k], t(`toolPrompt.sheet.${k}`), 'script')),
  ]
}
