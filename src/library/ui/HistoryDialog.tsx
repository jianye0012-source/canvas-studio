import { useReactFlow } from '@xyflow/react'
import { useEffect, useRef, useState } from 'react'

import { download } from '../../platform/download'
import { t } from '../../platform/i18n'
import { BASE } from '../../canvas/layout'
import { backfillHistory, loadHistory, rateHistory, removeHistory, useHistory, type HistoryEntry } from '../library'
import { mediaDraft } from '../assets'
import { openSaveAsset } from './AssetDialogs'
import { attachMedia, sendPicked } from './assetActions'
import { ApplyButton } from './ApplyButton'
import { freeSpot } from '../../canvas/placement'
import { ratingOf, setRating } from '../../canvas/rating'
import { useReel } from '../../canvas/store'
import { IconListView } from '../../ui/assetIcons'
import { useFocusNode } from './AssetsDrawer'
import { HistoryViewer } from './HistoryViewer'
import { IconGrid, IconGrid9, IconStarFilled } from '../../generation/ui/icons'
import { IconCheck, IconChevron, IconClose, IconDownload, IconFrame, IconPlus, IconTrash, KIND_ICONS } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { useUi } from '../../canvas/ui/uiState'
import { useMarquee } from './useMarquee'
import '../../styles/library.css'
import { ask } from '../../ui/ask'

const MEDIA = ['image', 'video', 'audio'] as const
type Media = (typeof MEDIA)[number]
const SIZES = [248, 182, 144, 130, 108]

type Rating = 'all' | 'unrated' | number

const RATINGS: Rating[] = ['all', 'unrated', 1, 2, 3, 4, 5]

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function Cell({ e }: { e: Pick<HistoryEntry, 'kind' | 'src' | 'name'> }) {
  const [length, setLength] = useState(0)
  const badge = length > 0 && <span className="cr-hist-length">{clock(length)}</span>
  if (e.kind === 'image') return <img src={e.src} loading="lazy" />
  if (e.kind === 'audio') {
    return (
      <span className="cr-hist-audio">
        <KIND_ICONS.audio size={22} /><small>{e.name}</small>
        <audio src={e.src} preload="metadata" hidden onLoadedMetadata={(ev) => setLength(ev.currentTarget.duration)} />{badge}
      </span>
    )
  }
  return (
    <>
      <video
        src={e.src}
        muted
        loop
        preload="metadata"
        onLoadedMetadata={(ev) => setLength(ev.currentTarget.duration)}
        onMouseEnter={(ev) => void ev.currentTarget.play().catch(() => {})}
        onMouseLeave={(ev) => { ev.currentTarget.pause(); ev.currentTarget.currentTime = 0 }}
      />
      {badge}
    </>
  )
}

const saveEntries = (list: HistoryEntry[]) => openSaveAsset(list.map((e) => mediaDraft(e.src, e.kind, e.src, e.name)))

const ratingName = (r: Rating) => (r === 'all' ? t('assets.allRatings') : r === 'unrated' ? t('sp.unrated') : `${r} ★`)

const day = (ms: number) => {
  if (!ms) return t('side.earlier')
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function HistoryPane({ close }: { close: () => void }) {
  const nodes = useReel((s) => s.nodes)
  const project = useReel((s) => s.id)
  const entries = useHistory((s) => s.entries)
  const toAgentOnly = useUi((s) => s.pickTo === 'agent')
  const rf = useReactFlow()
  const focus = useFocusNode()
  const [scope, setScope] = useState<'all' | 'canvas'>('all')
  const [kind, setKind] = useState<Media>('image')
  const [rating, pickRating] = useState<Rating>('all')
  const [oldest, setOldest] = useState(false)
  const [size, setSize] = useState(2)
  const [viewing, setViewing] = useState<string | null>(null)
  // opens on a kind that has entries: the remembered one when it has any, else the first that does
  const settled = useRef(false)
  useEffect(() => {
    if (settled.current || !entries.length) return
    settled.current = true
    if (!entries.some((e) => e.kind === kind)) setKind(MEDIA.find((k) => entries.some((e) => e.kind === k)) ?? kind)
  }, [entries, kind])
  const [batch, setBatch] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const marquee = useMarquee(batch, picked, setPicked)
  const [pop, setPop] = useState<'rating' | 'rate' | null>(null)
  const ratingRef = useRef<HTMLButtonElement>(null)
  const rateRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    void loadHistory()
    const { nodes: all, id } = useReel.getState()
    backfillHistory(all.flatMap((n) => (MEDIA.includes(n.type as never)
      ? n.data.outputs
        .filter((src) => src.includes('type=output'))
        .map((src) => ({ src, kind: n.type as Media, name: n.data.name, prompt: n.data.prompt, project: id, node: n.id, created: 0 }))
      : [])))
  }, [])

  const nodeOf = (e: HistoryEntry) => (e.project === project ? nodes.find((n) => n.id === e.node) : undefined)
  const entryRating = (e: HistoryEntry) => {
    const node = nodeOf(e)
    return e.rating ?? (node ? ratingOf(node, e.src) : 0)
  }
  const pool = entries.filter((e) => (scope === 'all' || e.project === project) && (rating === 'all' || entryRating(e) === (rating === 'unrated' ? 0 : rating)))
  const items = pool.filter((e) => e.kind === kind)
  if (oldest) items.reverse()
  const groups = items.reduce<[string, HistoryEntry[]][]>((acc, e) => {
    const label = day(e.created)
    const last = acc[acc.length - 1]
    if (last && last[0] === label) last[1].push(e)
    else acc.push([label, [e]])
    return acc
  }, [])
  const chosen = items.filter((e) => picked.includes(e.src))

  const toggle = (srcs: string[]) => {
    const all = srcs.every((s) => picked.includes(s))
    setPicked(all ? picked.filter((s) => !srcs.includes(s)) : [...new Set([...picked, ...srcs])])
  }
  const media = (list: HistoryEntry[]) => list.map((e) => ({ name: e.name, kind: e.kind, src: e.src }))
  const sent = (list: HistoryEntry[]) => sendPicked(media(list))
  const place = (list: HistoryEntry[]) => {
    if (sent(list)) return close()
    // opened from a node's + handle: the picks go beside that node and are linked to it
    const from = useUi.getState().historyFrom
    const center = from?.at ?? rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
    const { addNode, link } = useReel.getState()
    list.forEach((e, i) => {
      const id = addNode(e.kind, freeSpot({ x: center.x - BASE / 2 + i * (BASE + 40), y: center.y - BASE / 2 }, BASE, BASE), { outputs: [e.src], name: e.name, prompt: e.prompt })
      if (from) from.source ? link(from.id, id) : link(id, from.id)
    })
    if (from) {
      useUi.setState({ historyFrom: null })
      close()
    }
  }
  const open = (e: HistoryEntry) => {
    if (batch) return toggle([e.src])
    setViewing(e.src)
  }
  const toCanvas = (e: HistoryEntry) => {
    if (sent([e])) return close()
    const node = nodeOf(e)
    if (node) focus(node)
    else place([e])
    close()
  }
  const rateOne = (e: HistoryEntry, v: number) => {
    rateHistory([e.src], v)
    const n = nodeOf(e)
    if (n) setRating(n.id, e.src, v)
  }
  const removeOne = (e: HistoryEntry) => void ask({ title: t('hist.deleteTitle'), message: t('hist.deleteOne'), confirm: t('home.delete'), danger: true }).then((ok) => ok && removeHistory([e.src]))
  const switchKind = async (k: Media) => {
    if (k === kind) return
    if (batch && picked.length && !(await ask({ title: t('hist.switchTitle'), message: t('hist.switchMessage'), confirm: t('hist.switchConfirm') }))) return
    setKind(k)
    setPicked([])
  }
  const rate = (v: number) => {
    setPop(null)
    rateHistory(chosen.map((e) => e.src), v)
    chosen.forEach((e) => { const n = nodeOf(e); if (n) setRating(n.id, e.src, v) })
  }
  const act = {
    remove: async () => {
      if (!(await ask({ title: t('hist.deleteManyTitle'), message: t('hist.deleteMany', chosen.length), confirm: t('home.delete'), danger: true }))) return
      removeHistory(chosen.map((e) => e.src))
      setPicked([])
    },
    download: () => chosen.forEach((e) => download(e.src)),
    save: () => saveEntries(chosen),
    add: () => { place(chosen); close() },
    agent: () => { attachMedia(media(chosen)); close() },
  }

  return (
    <div className="cr-libdlg-pane">
        <header className="cr-hist-head">
          <b>{t('side.history')}</b>
          <span className="cr-gen-fill" />
          <label className="cr-hist-size" title={t('hist.size')}>
            <IconGrid size={14} />
            <input type="range" min={0} max={SIZES.length - 1} step={1} value={size} onChange={(e) => setSize(Number(e.target.value))} />
            <IconGrid9 size={14} />
          </label>
          <button className="cr-chars-icon" title={t('chars.close')} onClick={close}><IconClose size={16} /></button>
        </header>
        <div className="cr-hist-bar">
          <div className="cr-hist-seg">
            {(['all', 'canvas'] as const).map((s) => <button key={s} className={s === scope ? 'is-active' : ''} onClick={() => setScope(s)}>{t(`hist.scope.${s}`)}</button>)}
          </div>
          <span className="cr-tool-sep" />
          {MEDIA.map((k) => (
            <button key={k} className={`cr-hist-tab${k === kind ? ' is-active' : ''}`} onClick={() => void switchKind(k)}>
              {t(`hist.kind.${k}`)}<small>{pool.filter((e) => e.kind === k).length}</small>
            </button>
          ))}
          <span className="cr-gen-fill" />
          <button ref={ratingRef} className="cr-hist-btn" onClick={() => setPop(pop === 'rating' ? null : 'rating')}>{ratingName(rating)}<IconChevron size={10} /></button>
          <button className="cr-hist-btn" onClick={() => setOldest(!oldest)}>⇅ {t(oldest ? 'hist.oldest' : 'hist.newest')}</button>
          <button className={`cr-hist-btn${batch ? ' is-active' : ''}`} title={t('hist.batchTip')} onClick={() => { setBatch(!batch); setPicked([]) }}>
            <IconListView size={14} />{t('hist.batch')}
          </button>
        </div>
        <div className="cr-hist-body" style={{ ['--cell' as string]: `${SIZES[size]}px` }} {...marquee.handlers}>
          {marquee.box && <div className="cr-hist-marquee" style={marquee.box} />}
          {items.length === 0 && <div className="cr-side-empty">{t('side.noHistory')}</div>}
          {groups.map(([label, list]) => {
            const srcs = list.map((e) => e.src)
            const some = srcs.some((s) => picked.includes(s))
            const all = srcs.every((s) => picked.includes(s))
            return (
              <section key={label}>
                <h5 className="cr-hist-day">
                  {batch && <button className={`cr-hist-check${all ? ' is-on' : some ? ' is-some' : ''}`} onClick={() => toggle(srcs)}>{all ? <IconCheck size={12} /> : some ? '–' : null}</button>}
                  {label}
                </h5>
                <div className="cr-hist-grid">
                  {list.map((e) => (
                    <div
                      key={e.src}
                      data-src={e.src}
                      role="button"
                      tabIndex={0}
                      className={`cr-hist-cell${picked.includes(e.src) ? ' is-picked' : ''}`}
                      title={e.prompt || e.name}
                      onClick={() => open(e)}
                      onKeyDown={(ev) => { if (ev.key === 'Enter') open(e) }}
                    >
                      <Cell e={e} />
                      {batch
                        ? <span className={`cr-hist-check${picked.includes(e.src) ? ' is-on' : ''}`}>{picked.includes(e.src) && <IconCheck size={12} />}</span>
                        : <button className="cr-hist-check cr-hist-quick" title={t('hist.batch')} onClick={(ev) => { ev.stopPropagation(); setBatch(true); setPicked([e.src]) }} />}
                      {entryRating(e) > 0 && <span className="cr-hist-stars">{'★'.repeat(entryRating(e))}</span>}
                      {!batch && (
                        <span className="cr-hist-acts" onClick={(ev) => ev.stopPropagation()}>
                          {!toAgentOnly && <button title={t('chars.addToCanvas')} onClick={() => toCanvas(e)}><IconPlus size={14} /></button>}
                          <button title={t('tools.download')} onClick={() => download(e.src)}><IconDownload size={14} /></button>
                          <button className="is-danger" title={t('home.delete')} onClick={() => removeOne(e)}><IconTrash size={14} /></button>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
        {viewing && (
          <HistoryViewer
            list={items}
            first={viewing}
            ratingOf={entryRating}
            onRate={rateOne}
            onSave={(e) => { setViewing(null); saveEntries([e]) }}
            onAdd={toCanvas}
            addLabel={t(toAgentOnly ? 'massets.add' : 'chars.addToCanvas')}
            onDelete={removeOne}
            onClose={() => setViewing(null)}
          />
        )}
        {batch && (
          <footer className="cr-hist-foot">
            <span className="cr-hist-count"><IconFrame size={14} />{t('home.picked', chosen.length)}</span>
            <span className="cr-gen-fill" />
            <button className="cr-hist-act is-danger" disabled={!chosen.length} onClick={() => void act.remove()}><IconTrash size={14} />{t('home.delete')}</button>
            <button className="cr-hist-act" disabled={!chosen.length} onClick={act.download}><IconDownload size={14} />{t('tools.download')}</button>
            <button ref={rateRef} className="cr-hist-act" disabled={!chosen.length} onClick={() => setPop('rate')}>☆ {t('hist.rate')}</button>
            <button className="cr-hist-act" disabled={!chosen.length} onClick={act.save}>{t('hist.save')}</button>
            <ApplyButton className="cr-hist-act is-primary" disabled={!chosen.length} onCanvas={act.add} onAgent={act.agent} />
          </footer>
        )}
        <Popover anchor={ratingRef.current} open={pop === 'rating'} onClose={() => setPop(null)} placement="bottom" className="cr-zoom-menu cr-drawer-menu">
          {RATINGS.map((v) => (
            <button key={v} onClick={() => { pickRating(v); setPop(null) }}>
              {typeof v === 'number' ? <span className="cr-drawer-star">{v}<IconStarFilled size={12} /></span> : ratingName(v)}{rating === v && <IconCheck />}
            </button>
          ))}
        </Popover>
        <Popover anchor={rateRef.current} open={pop === 'rate'} onClose={() => setPop(null)} className="cr-zoom-menu cr-drawer-menu">
          {[5, 4, 3, 2, 1].map((v) => <button key={v} onClick={() => rate(v)}><span className="cr-drawer-star">{v}<IconStarFilled size={12} /></span></button>)}
          <button onClick={() => rate(0)}>{t('hist.unrate')}</button>
        </Popover>
    </div>
  )
}
