import { useEffect } from 'react'

import { t } from '../../../platform/i18n'
import { linkStale, loadSubjects, slotUrl, stateOf, subjectLink, useLibrary } from '../../../library/library'
import { isMedia, useReel, type ReelNode } from '../../../canvas/store'
import { IconRedo } from '../../../ui/icons'
import { Btn, Sep } from '../../ui/Bar'

export function SubjectSync({ node }: { node: ReelNode }) {
  const link = isMedia(node) ? node.data.subject : undefined
  const subject = useLibrary((s) => s.subjects.find((x) => x.id === link?.id))
  useEffect(() => { if (link) void loadSubjects() }, [link?.id])
  if (!link || !subject || !linkStale(link, subject)) return null
  const state = link.state ?? null
  const src = slotUrl(stateOf(subject, state), link.slot ?? 'fullBody')
  const update = () => useReel.getState().patch(node.id, {
    subject: subjectLink(subject, state, link.slot),
    ...(node.type === 'image' && src && { outputs: [src, ...node.data.outputs.filter((o) => o !== src)], current: 0 }),
  })
  return (
    <>
      <Btn icon={<IconRedo />} label={t('voicelink.update')} title={t('voicelink.updateTip')} onClick={update} />
      <Sep />
    </>
  )
}
