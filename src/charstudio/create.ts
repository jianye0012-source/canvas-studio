import { create } from 'zustand'

import { uploadFile } from '../platform/gateway/api'
import { queuePrompt, waitForFiles } from '../platform/gateway/queue'
import { t } from '../platform/i18n'
import { addSubject, defaultImage, type Subject } from '../library/library'
import { defaultSettings } from '../generation/settings'
import { finishImage } from '../generation/finish'
import { tasksOf } from '../generation/ops'
import { editBase, t2iBase } from '../generation/base'
import { AGES } from './appearance'
import { parseProfile } from './parse'
import { imageSize } from '../generation/size'

export type Stage = 'idle' | 'preparing' | 'uploading' | 'parsing' | 'generating' | 'creating' | 'completed' | 'failed'

interface Creation { stage: Stage; percent: number; job: string | null; subject: string | null; error: string; name: string }

export const useCreation = create<Creation>(() => ({ stage: 'idle', percent: 0, job: null, subject: null, error: '', name: '' }))

export const running = (stage: Stage) => stage !== 'idle' && stage !== 'completed' && stage !== 'failed'

export interface CreateInput { prompt: string; fallback: string; description: string; name?: string; age?: string; image?: string | File }

const NAME_FROM_PROMPT = 18

export const fallbackName = (prompt: string) => Array.from(prompt.trim()).slice(0, NAME_FROM_PROMPT).join('') || t('p2.newRole')

const POSE = 'Full body from head to toe with the feet visible, front view, standing straight, plain light gray studio background, even soft lighting.'

const rolePrompt = (traits: string, reference: boolean) => (reference
  ? `Using the person in the image as the only identity reference, create a full-body character reference photo of the same person: ${traits} ${POSE}`
  : `Character reference photo: ${traits} ${POSE}`)

async function generate(prompt: string, reference?: string): Promise<string> {
  const size = imageSize({ ...defaultSettings('image'), ratio: '3:4' })
  const base = reference ? await editBase({ image: reference, prompt, size, tool: 'charCreateRef' }) : await t2iBase({ prompt, size, tool: 'charCreate' })
  const built = await finishImage(base, { ...defaultSettings('image'), background: 'transparent' })
  const id = await queuePrompt(tasksOf(built)[0])
  useCreation.setState({ job: id })
  const [out] = await waitForFiles(id)
  return out
}

export async function createCharacter({ name, fallback, prompt, description, age, image }: CreateInput): Promise<string | undefined> {
  if (running(useCreation.getState().stage)) return
  const step = (stage: Stage, percent: number) => useCreation.setState({ stage, percent })
  useCreation.setState({ stage: 'preparing', percent: 0, job: null, subject: null, error: '', name: name ?? fallback })
  try {
    if (image instanceof File) step('uploading', 8)
    const reference = image instanceof File ? await uploadFile(image, image.name) : image
    step('parsing', 24)
    const profile = await parseProfile(prompt, reference)
    const attrs = age ? { ...profile.attrs, age } : profile.attrs
    const traits = age ? `${profile.prompt} The selected age takes precedence: make them ${AGES[age]}.` : profile.prompt
    const role = name ?? profile.name ?? fallback
    useCreation.setState({ name: role })
    step('generating', 36)
    const url = await generate(rolePrompt(traits, !!reference), reference)
    step('creating', 92)
    const id = await addSubject({ name: role, kind: 'character', description, image: url, attrs, version: 1, fresh: true })
    useCreation.setState({ stage: 'completed', percent: 100, job: null, subject: id })
    return id
  } catch (e) {
    useCreation.setState({ stage: 'failed', job: null, error: e instanceof Error ? e.message : String(e) })
  }
}

export const AGE_OPTIONS = Object.keys(AGES)

export const ageVersion = (s: Subject, age: string, name: string) => createCharacter({
  name,
  fallback: name,
  description: s.description,
  age,
  image: defaultImage(s),
  prompt: 'keep their identity, gender, recognizable facial features, cultural background, hairstyle, outfit and art style, ' +
    `and change only the age-related appearance and body proportions so they look like ${AGES[age]}, with the outfit kept complete`,
})

export async function copyRole(s: Subject): Promise<string> {
  const { id: _, created: __, ...rest } = s
  return addSubject({ ...structuredClone(rest), name: t('p2.roleCopy', s.name), version: 1, fresh: true })
}
