import { saveBlob } from '../platform/download'
import { t } from '../platform/i18n'
import { kindNode } from '../canvas/store'
import { useEdit } from './editStore'
import { jianyingEntries } from './jianying'
import { pack, projectOf, safeName, type Project } from './nle'
import { premiereEntries } from './premiere'

export type NleFormat = 'premiere' | 'jianying'

const FORMATS = {
  premiere: { entries: premiereEntries, prefix: 'nle.premiere' },
  jianying: { entries: jianyingEntries, prefix: 'nle.jianying' },
}

type Picked = { status: 'selected'; handle: FileSystemFileHandle } | { status: 'unsupported' | 'cancelled' | 'failed' }
type Picker = { showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle> }

async function pickTarget(name: string, description: string): Promise<Picked> {
  const w = window as unknown as Picker
  if (!w.showSaveFilePicker) return { status: 'unsupported' }
  try {
    return { status: 'selected', handle: await w.showSaveFilePicker({ suggestedName: name, types: [{ description, accept: { 'application/zip': ['.zip'] } }] }) }
  } catch (e) {
    return { status: e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed' }
  }
}

async function writeTo(handle: FileSystemFileHandle, blob: Blob) {
  const w = await handle.createWritable()
  await w.write(blob)
  await w.close()
}

export async function exportNle(nodeId: string, format: NleFormat, setBusy: (busy: boolean) => void) {
  const node = kindNode(nodeId, 'video')
  if (!node) return
  const { tl, notify } = useEdit.getState()
  let project: Project
  try {
    project = projectOf(tl, node)
  } catch (e) {
    return notify((e as Error).message)
  }
  const { entries, prefix } = FORMATS[format]
  const file = `${safeName(project.name)}-${format}.zip`
  const target = await pickTarget(file, t(`${prefix}Zip`))
  if (target.status === 'cancelled') return
  notify(target.status === 'unsupported' ? t('nle.saveUnsupported') : target.status === 'failed' ? t('nle.saveFailed') : t(`${prefix}PackSelected`))
  setBusy(true)
  try {
    const blob = await pack(project, (paths) => entries(project, paths))
    if (target.status === 'selected' && await writeTo(target.handle, blob).then(() => true, () => false)) return notify(t(`${prefix}Saved`))
    saveBlob(blob, file)
    notify(t(target.status === 'selected' ? 'nle.writeFailed' : `${prefix}Exported`))
  } catch (e) {
    notify(t(`${prefix}Failed`, (e as Error).message))
  } finally {
    setBusy(false)
  }
}
