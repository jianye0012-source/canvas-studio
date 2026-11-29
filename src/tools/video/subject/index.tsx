import { t } from '../../../platform/i18n'
import { block } from '../../ui/items'
import { part } from '../../ui/part'
import type { Mode, ToolDef } from '../../ui/tools'
import { noVace } from '../vace'
import op from './op'

const layer = part(() => import('../ui/SubjectMarks').then((m) => m.SubjectLayer))

const replace: Mode = { panel: part(() => import('../ui/SubjectPanel').then(({ SubjectPanel }) => ({ node, src }) => <SubjectPanel node={node} src={src} mode="replace" />)), layer }

/** Modify: edit the reference frame first, then carry it through the clip. */
const modify: Mode = { panel: part(() => import('../clipEdit/ui/EditPanel').then(({ EditPanel }) => EditPanel)), layer }

export default {
  op,
  entries: [
    { bar: 'video', slot: 'subject', order: 2, item: (c) => ({ label: t('vt.subject.modify'), act: () => c.open('subjectModify'), ...block(noVace(c.meta[2])) }) },
    { bar: 'video', slot: 'subject', order: 3, item: (c) => ({ label: t('vt.subject.replace'), act: () => c.open('subjectReplace'), ...block(noVace(c.meta[2])) }) },
  ],
  modes: { subjectModify: modify, subjectReplace: replace },
} satisfies ToolDef
