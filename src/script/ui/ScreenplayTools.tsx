import { useRef, useState } from 'react'

import { useBot } from '../../agent/bot'
import { t } from '../../platform/i18n'
import { downloadScreenplay, handoff, kindOf, parse, storyboard, useEditing } from '../screenplay'
import type { NodeOf } from '../../canvas/store'
import { IconChevron } from '../../ui/icons'
import { Popover } from '../../ui/Popover'

const IMAGES = ['character', 'location', 'prop'] as const

function Menu({ title, items, onPick }: { title: string; items: [string, string][]; onPick: (key: string) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className="cr-nt-btn" disabled={!items.length} onClick={() => setOpen(!open)}>{title}<IconChevron /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu cr-sp-menu">
        {items.map(([key, label]) => <button key={key} onClick={() => { setOpen(false); onPick(key) }}>{label}</button>)}
      </Popover>
    </>
  )
}

export function ScreenplayTools({ node }: { node: NodeOf<'script'> }) {
  const agent = useBot((s) => s.enabled)
  const list = parse(node.data.text)
  const episodes = list.filter((s) => s.name && kindOf(s.name) === 'episode').map((s): [string, string] => [s.name, s.name])
  const images = IMAGES.filter((k) => list.some((s) => s.name && kindOf(s.name) === k)).map((k): [string, string] => [k, t(`screenplay.image.${k}`)])
  return (
    <>
      {agent && <Menu title={t('screenplay.images')} items={images} onPick={(k) => void handoff(node, k as typeof IMAGES[number])} />}
      {agent && <button className="cr-nt-btn" onClick={() => void handoff(node, 'omni')}>{t('screenplay.omni')}</button>}
      <Menu title={t('screenplay.storyboard')} items={episodes} onPick={(name) => storyboard(node, name)} />
      <span className="cr-nt-sep" />
      <button className="cr-nt-btn" onClick={() => useEditing.setState({ id: node.id })}>{t('screenplay.openEditor')}</button>
      <button className="cr-nt-btn" onClick={() => downloadScreenplay(node)}>{t('script.download')}</button>
    </>
  )
}
