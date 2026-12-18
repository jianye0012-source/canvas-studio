import { useReactFlow } from '@xyflow/react'
import { useRef, useState, type ReactNode } from 'react'

import { duplicate } from '../../canvas/commands'
import { t } from '../../platform/i18n'
import { ratingOf } from '../../canvas/rating'
import { isViewUrl, previewUrl } from '../../canvas/thumbs'
import { renameNode } from '../../canvas/rename'
import { currentOutput, kindOf, useReel, type ReelNode } from '../../canvas/store'
import { focusNodes } from '../../canvas/ui/viewMoves'
import { IconCollapseAll, IconCollapseLeft, IconExpandAll, IconFolder, IconListView, IconLocate } from '../../ui/assetIcons'
import { AssetLibrary } from './AssetLibrary'
import { useEscape } from '../../ui/escape'
import { IconFilter, IconGrid, IconStar, IconStarFilled } from '../../generation/ui/icons'
import { IconCheck, IconChevron, IconClose, IconMore, IconSearch, KIND_ICONS } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { download } from '../../platform/download'
import { deleteFromMenu } from '../../canvas/ui/nodeActions'
import { attach } from '../../agent/modes'
import { nodeItem } from '../../agent/ui/AgentComposer'
import { useBot } from '../../agent/bot'
import { useTool } from '../../tools/mode'
import { CanvasTitle, LogoMenu } from '../../canvas/ui/TopBar'
import { useUi } from '../../canvas/ui/uiState'
import '../../styles/library.css'

const KINDS = ['all', 'text', 'image', 'video', 'edit', 'audio', 'script'] as const
type KindFilter = (typeof KINDS)[number]

export function useFocusNode() {
  const rf = useReactFlow()
  return (node: ReelNode) => {
    const { nodes, edges, setGraph } = useReel.getState()
    setGraph(nodes.map((n) => ({ ...n, selected: n.id === node.id })), edges)
    focusNodes(rf, [node.id])
  }
}

function Thumb({ node }: { node: ReelNode }) {
  const src = currentOutput(node)
  const Icon = KIND_ICONS[node.type!]
  if (src && node.type === 'image') return <img className="cr-tree-thumb" src={src} loading="lazy" />
  if (src && node.type === 'video' && isViewUrl(src)) return <img className="cr-tree-thumb" src={previewUrl(src, 256, 1)} loading="lazy" />
  if (src && node.type === 'video') return <video className="cr-tree-thumb" src={src} muted preload="metadata" />
  return <span className="cr-tree-thumb is-icon"><Icon size={16} /></span>
}

type Menu = { node: ReelNode; anchor: HTMLElement } | null

export function AssetsDrawer() {
  const nodes = useReel((s) => s.nodes)
  const searching = useUi((s) => s.assetSearch)
  const rf = useReactFlow()
  const focus = useFocusNode()
  const [tab, setTab] = useState<'canvas' | 'assets'>('canvas')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')
  const [ratings, setRatings] = useState<number[]>([])
  const [favs, setFavs] = useState(false)
  const [grid, setGrid] = useState(false)
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [renaming, setRenaming] = useState<string | null>(null)
  const [menu, setMenu] = useState<Menu>(null)
  const [pop, setPop] = useState<'kind' | 'rating' | 'view' | null>(null)
  const kindRef = useRef<HTMLButtonElement>(null)
  const ratingRef = useRef<HTMLButtonElement>(null)
  const viewRef = useRef<HTMLButtonElement>(null)

  const q = query.trim().toLowerCase()
  const filtering = kind !== 'all' || ratings.length > 0 || !!q || favs
  const passes = (n: ReelNode) => (!favs || !!n.data.favorite) && (kind === 'all' || kindOf(n) === kind) && (!ratings.length || ratings.includes(ratingOf(n)))
  const named = (n: ReelNode) => !q || [n.data.name, n.data.prompt, n.data.text].some((s) => s.toLowerCase().includes(q))
  const ids = new Set(nodes.map((n) => n.id))
  const childrenOf = (id: string | null) => nodes.filter((n) => (id ? n.parentId === id : !n.parentId || !ids.has(n.parentId)))
  const visible = (n: ReelNode): boolean => (n.type === 'group' ? !filtering || childrenOf(n.id).some(visible) : passes(n) && named(n))
  const shown = nodes.filter((n) => n.type !== 'group' && visible(n)).length
  const groups = nodes.filter((n) => n.type === 'group').map((n) => n.id)
  const ratingLabel = ratings.length === 0 ? t('assets.allRatings') : ratings.length === 1 ? `${ratings[0]} ★` : t('assets.multiRatings')

  const closeSearch = () => { useUi.setState({ assetSearch: false }); setQuery('') }
  useEscape(() => {
    if (!useTool.getState().tool && !document.querySelector('.cr-dialog-mask, .cr-lightbox, [role="dialog"]')) useUi.setState({ panel: null, assetSearch: false })
  })
  const toggleGroup = (id: string) => setCollapsed(collapsed.includes(id) ? collapsed.filter((x) => x !== id) : [...collapsed, id])
  const rename = (n: ReelNode, value: string) => {
    setRenaming(null)
    renameNode(n.id, value.trim())
  }
  const act = (fn: (n: ReelNode) => void) => { if (menu) fn(menu.node); setMenu(null) }
  const star = (n: ReelNode) => {
    useReel.getState().patch(n.id, { favorite: !n.data.favorite })
    toast(t(n.data.favorite ? 'favs.removed' : 'favs.added'))
  }
  const copy = (n: ReelNode) => {
    const { nodes: all, edges, setGraph } = useReel.getState()
    setGraph(all.map((x) => ({ ...x, selected: x.id === n.id })), edges)
    duplicate()
  }

  const name = (n: ReelNode) => (renaming === n.id
    ? (
      <input
        className="cr-tree-rename"
        autoFocus
        defaultValue={n.data.name}
        maxLength={120}
        onFocus={(e) => e.currentTarget.select()}
        onClick={(e) => e.stopPropagation()}
        onBlur={(e) => rename(n, e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null) } }}
      />
    )
    : <span className="cr-tree-name">{n.data.name}</span>)

  const groupRow = (g: ReelNode, depth: number) => {
    const open = filtering || !collapsed.includes(g.id)
    return (
      <div className="cr-tree-row" style={{ paddingLeft: depth * 22 }}>
        <button className="cr-tree-twist" aria-expanded={open} onClick={() => toggleGroup(g.id)}><span className={open ? '' : 'is-closed'}><IconChevron /></span></button>
        <button className="cr-tree-main" onClick={() => toggleGroup(g.id)} onDoubleClick={() => setRenaming(g.id)}>
          <span className="cr-tree-folder"><IconFolder size={22} /></span>
          {name(g)}
        </button>
        <span className="cr-tree-acts is-always">
          <button title={t('assets.locateGroup')} onClick={() => focus(g)}><IconLocate /></button>
        </span>
      </div>
    )
  }

  const nodeRow = (n: ReelNode, depth: number) => (
    <div key={n.id} className={`cr-tree-row${n.selected ? ' is-active' : ''}`} style={{ paddingLeft: depth * 22 }}>
      <span className="cr-tree-twist" />
      <button className="cr-tree-main" title={t('assets.locate')} onClick={() => focus(n)} onDoubleClick={() => setRenaming(n.id)}>
        <Thumb node={n} />
        {name(n)}
        {n.data.job && <span className="cr-side-dot" />}
      </button>
      <span className={`cr-tree-acts${n.data.favorite ? ' has-star' : ''}`}>
        <button
          className={`cr-tree-star${n.data.favorite ? ' is-on' : ''}`}
          title={t(n.data.favorite ? 'favs.unfavorite' : 'favs.favorite')}
          onClick={() => star(n)}
        >{n.data.favorite ? <IconStarFilled size={14} /> : <IconStar size={14} />}</button>
        <button title={t('assets.more')} onClick={(e) => setMenu({ node: n, anchor: e.currentTarget })}><IconMore size={14} /></button>
        <button title={t('assets.locate')} onClick={() => focus(n)}><IconLocate /></button>
      </span>
    </div>
  )

  const tile = (n: ReelNode) => (
    <button
      key={n.id}
      className={`cr-tree-tile${n.selected ? ' is-active' : ''}`}
      title={n.data.name}
      onClick={() => focus(n)}
      onContextMenu={(e) => { e.preventDefault(); setMenu({ node: n, anchor: e.currentTarget }) }}
    >
      <Thumb node={n} />
      <span>{n.data.name}</span>
    </button>
  )

  const branch = (parent: string | null, depth: number): ReactNode[] => {
    const out: ReactNode[] = []
    let run: ReelNode[] = []
    const flush = () => { if (run.length) out.push(<div key={`g-${run[0].id}`} className="cr-tree-grid" style={{ paddingLeft: depth * 22 }}>{run.map(tile)}</div>); run = [] }
    for (const n of childrenOf(parent).filter(visible)) {
      if (n.type === 'group') {
        flush()
        out.push(<div key={n.id}>{groupRow(n, depth)}{(filtering || !collapsed.includes(n.id)) && branch(n.id, depth + 1)}</div>)
      } else if (grid) run.push(n)
      else out.push(nodeRow(n, depth))
    }
    flush()
    return out
  }

  return (
    <aside className="cr-drawer">
      <div className="cr-drawer-head">
        <LogoMenu />
        <div className="cr-drawer-title"><CanvasTitle /></div>
      </div>
      <div className="cr-drawer-tabs">
        {(['canvas', 'assets'] as const).map((k) => <button key={k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`assets.tab.${k}`)}</button>)}
      </div>
      {tab === 'assets' ? <AssetLibrary /> : (
        <>
          <div className="cr-drawer-bar">
            {searching ? (
              <label className="cr-drawer-search">
                <IconSearch />
                <input
                  autoFocus
                  placeholder={t('assets.searchNode')}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeSearch() } }}
                />
              </label>
            ) : (
              <button className="cr-drawer-icon" title={t('assets.searchNode')} onClick={() => useUi.setState({ assetSearch: true })}><IconSearch /></button>
            )}
            <button
              className={`cr-drawer-icon${favs ? ' is-active' : ''}`}
              title={t(favs ? 'favs.onlyTip' : 'favs.showOnly')}
              aria-pressed={favs}
              onClick={() => setFavs(!favs)}
            >
              {favs ? <IconStarFilled /> : <IconStar />}
            </button>
            <button
              ref={kindRef}
              className={`cr-drawer-icon${kind !== 'all' ? ' is-active' : ''}`}
              title={t('assets.filterBy', t(`assets.kind.${kind}`))}
              onClick={() => setPop(pop === 'kind' ? null : 'kind')}
            >
              <IconFilter />
            </button>
            {searching ? <button className="cr-drawer-icon" title={t('assets.closeSearch')} onClick={closeSearch}><IconClose size={16} /></button> : (
              <>
                <button ref={ratingRef} className="cr-drawer-rating" onClick={() => setPop(pop === 'rating' ? null : 'rating')}>{ratingLabel}<IconChevron size={10} /></button>
                <span className="cr-gen-fill" />
                <button ref={viewRef} className="cr-drawer-icon" title={t('assets.display')} onClick={() => setPop(pop === 'view' ? null : 'view')}>{grid ? <IconGrid /> : <IconListView />}</button>
              </>
            )}
          </div>
          <div className="cr-tree">
            {branch(null, 0)}
            {filtering && shown === 0 && <div className="cr-side-empty">{t(!favs ? 'assets.noMatch' : q || kind !== 'all' || ratings.length ? 'favs.noMatch' : 'favs.empty')}</div>}
          </div>
        </>
      )}
      <div className="cr-drawer-foot">
        <button className="cr-drawer-icon" title={t('assets.collapse')} onClick={() => useUi.setState({ panel: null, assetSearch: false })}><IconCollapseLeft /></button>
        <span>{t('assets.count', nodes.filter((n) => n.type !== 'group').length)}</span>
      </div>
      <Popover anchor={kindRef.current} open={pop === 'kind'} onClose={() => setPop(null)} placement="bottom" className="cr-zoom-menu cr-drawer-menu">
        {KINDS.map((k) => <button key={k} onClick={() => { setKind(k); setPop(null) }}>{t(`assets.kind.${k}`)}{kind === k && <IconCheck />}</button>)}
      </Popover>
      <Popover anchor={ratingRef.current} open={pop === 'rating'} onClose={() => setPop(null)} placement="bottom" className="cr-zoom-menu cr-drawer-menu">
        <button onClick={() => setRatings([])}>{t('assets.allRatings')}{ratings.length === 0 && <IconCheck />}</button>
        {[1, 2, 3, 4, 5].map((v) => (
          <button key={v} onClick={() => setRatings(ratings.includes(v) ? ratings.filter((x) => x !== v) : [...ratings, v].sort((a, b) => a - b))}>
            <span className="cr-drawer-star">{v}<IconStarFilled size={12} /></span>{ratings.includes(v) && <IconCheck />}
          </button>
        ))}
      </Popover>
      <Popover anchor={viewRef.current} open={pop === 'view'} onClose={() => setPop(null)} placement="bottom" className="cr-zoom-menu cr-drawer-menu">
        <button onClick={() => { setGrid(false); setPop(null) }}><span><IconListView />{t('assets.listView')}</span>{!grid && <IconCheck />}</button>
        <button onClick={() => { setGrid(true); setPop(null) }}><span><IconGrid />{t('assets.gridView')}</span>{grid && <IconCheck />}</button>
        <div className="cr-menu-sep" />
        <button disabled={!groups.length} onClick={() => { setCollapsed([]); setPop(null) }}><span><IconExpandAll />{t('assets.expandAll')}</span></button>
        <button disabled={!groups.length} onClick={() => { setCollapsed(groups); setPop(null) }}><span><IconCollapseAll />{t('assets.collapseAll')}</span></button>
      </Popover>
      <Popover anchor={menu?.anchor ?? null} open={!!menu} onClose={() => setMenu(null)} placement="bottom" className="cr-zoom-menu cr-drawer-menu">
        <button onClick={() => act((n) => setRenaming(n.id))}>{t('home.rename')}</button>
        <button onClick={() => act(copy)}>{t('assets.copy')}</button>
        <button onClick={() => act(star)}>{t(menu?.node.data.favorite ? 'favs.unfavorite' : 'favs.favorite')}</button>
        {menu && menu.node.type !== 'text' && menu.node.type !== 'script' && currentOutput(menu.node) && <button onClick={() => act((n) => download(currentOutput(n)!))}>{t('tools.download')}</button>}
        <button onClick={() => act((n) => { attach(nodeItem(n)); useBot.setState({ open: true }) })}>{t('assets.toAgent')}</button>
        <div className="cr-menu-sep" />
        <button className="is-danger" onClick={() => act((n) => void deleteFromMenu(n, (nodes) => rf.deleteElements({ nodes })))}>{t('home.delete')}</button>
      </Popover>
    </aside>
  )
}
