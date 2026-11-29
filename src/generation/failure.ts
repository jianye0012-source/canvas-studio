import { api } from '../platform/gateway/api'
import { hostNames, useInstances } from '../platform/gateway/instances'
import { JobError } from '../platform/gateway/jobError'
import { t } from '../platform/i18n'

/** What a node shows for a failed job: a short line, the machine's own text behind a details toggle, and machines that could run it. */
export interface Failure { error: string; errorDetail?: string; retryOn?: string[] }

/** The models folder a loader input reads from. */
const FOLDERS: Record<string, string> = {
  ckpt_name: 'checkpoints', unet_name: 'diffusion_models', vae_name: 'vae', lora_name: 'loras', control_net_name: 'controlnet',
  clip_name: 'text_encoders', clip_name1: 'text_encoders', clip_name2: 'text_encoders', clip_name3: 'text_encoders', style_model_name: 'style_models',
}
const CLASS_FOLDERS: [RegExp, string][] = [[/^Upscale/, 'upscale_models'], [/CLIPVision/, 'clip_vision'], [/^INPAINT_/, 'inpaint'], [/^SAM3/, 'sam3'], [/^Load(DA3|MoGe)Model$/, 'geometry_estimation']]

const MISSING_NODE = /Node '([^']+)' not found|node (?:type )?'?([A-Za-z0-9_]+)'? does not exist/i
const MISSING_MODEL = /^([A-Za-z0-9_]+): Value not in list \((\w+): '([^']+)'/

type Info = { python_module?: string; input?: Record<string, Record<string, unknown>> } | undefined

async function infoOn(classType: string, host: string): Promise<Info | null> {
  const path = host === 'local' ? `/object_info/${encodeURIComponent(classType)}` : `/comfyreel/remote/object_info/${host}/${encodeURIComponent(classType)}`
  const res = await api(path, { signal: AbortSignal.timeout(5000) }).catch(() => null)
  if (!res?.ok) return null
  return (await res.json().catch(() => ({})))[classType]
}

/** The node pack a class comes from, read from a machine that has it: `custom_nodes.<pack>` in its python module. */
const packOf = (info: Info | null) => info?.python_module?.match(/^custom_nodes\.([^.]+)/)?.[1]

const listed = (info: Info, key: string, file: string) => {
  const spec = info?.input?.required?.[key] ?? info?.input?.optional?.[key]
  const options: unknown = Array.isArray(spec) ? (Array.isArray(spec[0]) ? spec[0] : (spec[1] as { options?: unknown[] })?.options) : null
  return Array.isArray(options) && options.some((o) => String(o).replaceAll('\\', '/').split('/').pop() === file.replaceAll('\\', '/').split('/').pop())
}

function otherMachines(machine: string): string[] {
  const lan = useInstances.getState().instances.filter((i) => i.enabled).map((i) => i.id)
  return lan.length ? ['local', ...lan].filter((id) => id !== machine) : []
}

/** Turns a machine's raw failure into a line a user can act on; other errors (already in the user's words) pass as they are. */
export async function failure(e: unknown): Promise<Failure> {
  const raw = e instanceof Error ? e.message : String(e)
  if (!(e instanceof JobError)) return { error: raw, errorDetail: undefined, retryOn: undefined }
  const [where] = hostNames([e.machine])
  const others = otherMachines(e.machine)
  const node = raw.match(MISSING_NODE)
  if (node) {
    const cls = node[1] ?? node[2]
    const infos = await Promise.all(others.map((h) => infoOn(cls, h)))
    const pack = infos.map(packOf).find(Boolean)
    return {
      error: pack ? t('fail.missingNode', where, cls, pack) : t('fail.missingNodeAny', where, cls),
      errorDetail: raw,
      retryOn: others.filter((_, i) => infos[i]),
    }
  }
  const model = raw.match(MISSING_MODEL)
  if (model) {
    const [, cls, key, file] = model
    const folder = FOLDERS[key] ?? CLASS_FOLDERS.find(([re]) => re.test(cls))?.[1]
    const infos = await Promise.all(others.map((h) => infoOn(cls, h)))
    return {
      error: folder ? t('fail.missingModel', where, file, folder) : t('fail.missingModelAny', where, file),
      errorDetail: raw,
      retryOn: others.filter((_, i) => listed(infos[i] ?? undefined, key, file)),
    }
  }
  return { error: t('fail.backend', where), errorDetail: raw, retryOn: undefined }
}
