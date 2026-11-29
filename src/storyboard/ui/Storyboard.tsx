import { useReactFlow } from '@xyflow/react'
import { useRef, useState, type ReactNode } from 'react'

import { useBot } from '../../agent/bot'
import { t } from '../../platform/i18n'
import { refDragProps } from '../../canvas/refDrag'
import { editNode, roleOf, ROLES, sortBoard, tagOf, type Role } from '../storyboard'
import { currentOutput, isEdit, upstream, useReel, type ReelNode } from '../../canvas/store'
import { useEdit } from '../../timeline/editStore'
import { AudioList } from './BoardAudio'
import { Item } from './BoardItem'
import { IconAgent, IconChevron, IconChevronRight, IconExpand, IconScissors, KIND_ICONS } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { StoryboardDetail } from './StoryboardDetail'
import { useUi } from '../../canvas/ui/uiState'
import '../../styles/storyboard.css'

type Column = 'text' | 'image' | 'video'
type VideoFilter = 'all' | 'final' | 'clips'

function Menu<T extends string>({ value, values, label, onPick, title }: { value: T; values: T[]; label: (v: T) => string; onPick: (v: T) => void; title?: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className="cr-sb-menu" onClick={() => setOpen(!open)}>{title}{label(value)}<IconChevron /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu">
        {values.map((v) => <button key={v} className={v === value ? 'is-active' : ''} onClick={() => { onPick(v); setOpen(false) }}>{label(v)}</button>)}
      </Popover>
    </>
  )
}

function TextList({ list, onOpen }: { list: ReelNode[]; onOpen: (id: string) => void }) {
  if (!list.length) return <div className="cr-sb-empty">{t('storyboard.noTextItems')}</div>
  return (
    <div className="cr-sb-rows">
      {list.map((n) => {
        const Icon = KIND_ICONS[n.type!]
        return (
          <button key={n.id} className={`cr-sb-row${n.data.error ? ' is-failed' : ''}`} {...refDragProps(n.id)} onClick={() => onOpen(n.id)}>
            {!n.data.error && <span className="cr-sb-row-icon"><Icon size={14} /></span>}
            <span className="cr-sb-name">{n.data.name}</span>
            {n.data.error && <span className="cr-sb-row-fail">{t('storyboard.failedDetail')}<IconChevronRight /></span>}
            {n.data.job && <span className="cr-spinner cr-spinner-sm" />}
          </button>
        )
      })}
    </div>
  )
}

function MediaList({ list, empty, wide, onOpen }: { list: ReelNode[]; empty: string; wide: boolean; onOpen: (id: string) => void }) {
  if (!list.length) return <div className="cr-sb-empty">{empty}</div>
  return <div className={`cr-sb-items${wide ? ' is-wide' : ''}`}>{list.map((n) => <Item key={n.id} node={n} onOpen={onOpen} />)}</div>
}

function Panel({ title, tools, children, className = '' }: { title: ReactNode; tools?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`cr-sb-panel ${className}`}>
      <header>{title}<span className="cr-gen-fill" />{tools}</header>
      <div className="cr-sb-scroll">{children}</div>
    </section>
  )
}

export function Storyboard() {
  const nodes = useReel((s) => s.nodes)
  const setView = useUi((s) => s.setView)
  const agentOpen = useBot((s) => s.open)
  const rf = useReactFlow()
  const [stack, setStack] = useState<string[]>([])
  const [wide, setWide] = useState<'image' | 'video' | null>(null)
  const [keyTab, setKeyTab] = useState<'key' | 'audio'>('key')
  const [role, setRole] = useState<Role | 'all'>('all')
  const [videoFilter, setVideoFilter] = useState<VideoFilter>('all')
  const [module, setModule] = useState<Column>('image')

  const of = (pick: (n: ReelNode) => boolean) => sortBoard(nodes.filter((n) => !tagOf(n) && pick(n)), nodes)
  const keys = sortBoard(nodes.filter((n) => { const r = roleOf(n, nodes); return !!r && (role === 'all' || r === role) }), nodes)
  const audios = of((n) => n.type === 'audio')
  const texts = of((n) => n.type === 'text' || n.type === 'script')
  const images = of((n) => n.type === 'image')
  const final = (n: ReelNode) => upstream(n.id).some(isEdit)
  const videos = of((n) => n.type === 'video' && !isEdit(n) && (videoFilter === 'all' || final(n) === (videoFilter === 'final')))
  const clips = videos.filter((n) => !final(n) && currentOutput(n))
  const detail = stack[stack.length - 1]

  const open = (id: string) => setStack([...stack, id])
  const locate = (id: string) => {
    setView('canvas')
    const { nodes: all, edges, setGraph } = useReel.getState()
    setGraph(all.map((n) => ({ ...n, selected: n.id === id })), edges)
    setTimeout(() => void rf.fitView({ nodes: [{ id }], duration: 300, padding: 0.4, maxZoom: 1 }), 50)
  }
  const edit = async () => {
    const id = await editNode(clips)
    locate(id)
    useEdit.getState().open(id)
  }

  const imagePanel = (
    <Panel
      title={<h3>{t('storyboard.image')}</h3>}
      tools={<button className="cr-sb-icon" title={t('storyboard.expandImages')} onClick={() => setWide(wide === 'image' ? null : 'image')}><IconExpand size={14} /></button>}
    >
      <MediaList list={images} empty={t('storyboard.noImages')} wide={wide === 'image'} onOpen={open} />
    </Panel>
  )
  const videoPanel = (
    <Panel
      className="cr-sb-videos"
      title={<h3>{t('storyboard.video')}</h3>}
      tools={<>
        <Menu value={videoFilter} values={['all', 'final', 'clips']} label={(v) => t(`storyboard.filter.${v}`)} onPick={setVideoFilter} />
        <button className="cr-sb-icon" title={t('storyboard.expandVideos')} onClick={() => setWide(wide === 'video' ? null : 'video')}><IconExpand size={14} /></button>
      </>}
    >
      <MediaList list={videos} empty={t('storyboard.noVideos')} wide={wide === 'video'} onOpen={open} />
      <button className="cr-sb-edit" disabled={!clips.length} title={t('storyboard.editHint')} onClick={() => void edit()}><IconScissors size={20} />{t('storyboard.edit')}</button>
    </Panel>
  )
  const lists = {
    text: <TextList list={texts} onOpen={open} />,
    image: <MediaList list={images} empty={t('storyboard.noImages')} wide={false} onOpen={open} />,
    video: <MediaList list={videos} empty={t('storyboard.noVideos')} wide={false} onOpen={open} />,
  }

  return (
    <div className="cr-sb">
      <div className="cr-sb-left">
        <section className="cr-sb-panel cr-sb-keys">
          <header>
            <button className={keyTab === 'key' ? 'is-active' : ''} onClick={() => setKeyTab('key')}>{t('storyboard.keys')}</button>
            {keyTab === 'key' && <Menu title="· " value={role} values={['all', ...ROLES]} label={(v) => t(`storyboard.role.${v}`)} onPick={setRole} />}
            <button className={keyTab === 'audio' ? 'is-active' : ''} onClick={() => setKeyTab('audio')}>{t('storyboard.audio')}</button>
          </header>
          {keyTab === 'key' && (keys.length
            ? (
              <div className="cr-sb-tiles">
                {keys.map((n) => {
                  const Icon = KIND_ICONS[n.type!]
                  return (
                    <button key={n.id} className="cr-sb-tile" title={n.data.name} {...refDragProps(n.id)} onClick={() => open(n.id)}>
                      {n.type === 'image' && currentOutput(n) ? <img src={currentOutput(n)!} loading="lazy" /> : <span><Icon size={16} /></span>}
                      <small>{n.data.name}</small>
                    </button>
                  )
                })}
              </div>
            )
            : <div className="cr-sb-empty">{t('storyboard.noKeys')}</div>)}
          {keyTab === 'audio' && <AudioList list={audios} onOpen={open} />}
        </section>
        {detail
          ? <Panel title={<Menu value={module} values={['text', 'image', 'video']} label={(v) => t(`storyboard.${v}`)} onPick={setModule} />}>{lists[module]}</Panel>
          : <Panel title={<h3>{t('storyboard.text')}</h3>}>{lists.text}</Panel>}
      </div>
      {detail
        ? <StoryboardDetail key={detail} id={detail} onBack={stack.length > 1 ? () => setStack(stack.slice(0, -1)) : null} onClose={() => setStack([])} onOpen={open} onLocate={locate} />
        : <>
          {wide !== 'video' && <div className={`cr-sb-col${wide ? ' is-wide' : ''}`}>{imagePanel}</div>}
          {wide !== 'image' && <div className={`cr-sb-col${wide ? ' is-wide' : ''}`}>{videoPanel}</div>}
        </>}
      <button className={`cr-director cr-sb-director${agentOpen ? ' is-active' : ''}`} onClick={() => useBot.setState({ open: !agentOpen })}>
        <span className="cr-agent-orb"><IconAgent /></span>{t('director.name')}
      </button>
    </div>
  )
}
