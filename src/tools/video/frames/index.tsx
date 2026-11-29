import { t } from '../../../platform/i18n'
import { attempt, toast } from '../../../ui/Toast'
import type { Entry, ToolDef } from '../../ui/tools'
import { captureFrame, liveTime } from '../frames'

export default {
  entries: (['current', 'first', 'last'] as const).map((at, i): Entry => ({
    bar: 'video', slot: 'frame', order: i,
    item: (c) => ({ label: t(`tb.frame.${at}`), act: () => attempt(captureFrame(c.node, c.src, at, liveTime(c.node.id)).then((name) => toast(t('p2av.captured', name)))) }),
  })),
} satisfies ToolDef
