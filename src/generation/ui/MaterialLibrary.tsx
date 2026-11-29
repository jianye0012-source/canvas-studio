import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { BASE } from '../../canvas/layout'
import { addMaterial, allMaterials, loadMaterials, markUsed, materialName, removeMaterial, toggleMaterialFavorite, useMaterials, type Material, type MaterialKind } from '../materials'
import { loadLoras, useLoras } from '../loras'
import { loraBase, modelOf, modelsFor } from '../models'
import { freeSpot } from '../../canvas/placement'
import { useReel, type NodeOf } from '../../canvas/store'
import { placeStyle } from '../styleNode'
import { confirmDelete } from '../../ui/ask'
import { useEscape } from '../../ui/escape'
import { IconClose, IconPlus, IconSearch, stroke } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { IconStar, IconStarFilled } from './icons'
import '../../styles/generation.css'

const TABS = ['library', 'favorites', 'recent'] as const
const FILTERS = ['all', 'prompt', 'lora', 'mine'] as const

type Filter = typeof FILTERS[number]

const CATEGORY: Record<string, string> = {
  'fx:orbit': 'camera', 'fx:dollyZoom': 'camera', 'fx:crashZoom': 'camera', 'fx:fpvDive': 'camera', 'fx:whipPan': 'camera',
  'fx:craneReveal': 'camera', 'fx:rackFocus': 'camera', 'fx:handheldChase': 'camera', 'fx:throughLens': 'camera',
  'fx:bulletTime': 'speed', 'fx:slowMotion': 'speed', 'fx:timelapse': 'speed', 'fx:speedRamp': 'speed',
  'fx:glitch': 'look', 'fx:filmBurn': 'look', 'fx:dreamGlow': 'look',
}

const CATEGORIES = { style: ['photo', 'anime', 'illustration', '3d'], effect: ['camera', 'speed', 'look'] }

const IconMinimize = () => stroke(18, <path d="M5 10h10" />)
const IconRestore = () => stroke(18, <rect x="4.5" y="4.5" width="11" height="11" rx="2" />)

const matches = (m: Material, filter: Filter) => filter === 'all' || (filter === 'lora' ? !!m.lora : filter === 'mine' ? !m.builtin : !m.lora)

function hue(id: string) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}

export function applyMaterial(m: Material, center: { x: number; y: number }) {
  if (m.kind === 'style') return void placeStyle(m, center)
  const { nodes, patch, addNode } = useReel.getState()
  const target = nodes.find((n): n is NodeOf<'video'> => !!n.selected && n.type === 'video' && !n.data.op)
  if (target?.data.settings.cameras?.length) return toast(t('pchip.cameraSet'))
  const id = target?.id ?? addNode('video', freeSpot({ x: center.x - BASE / 2, y: center.y - BASE / 2 }, BASE, BASE))
  const node = useReel.getState().nodes.find((n) => n.id === id)!
  patch(id, { settings: { ...node.data.settings, effect: m.id } })
  markUsed(m.id)
}

function NewMaterial({ kind, onDone }: { kind: MaterialKind; onDone: () => void }) {
  const loras = useLoras((st) => st.all) ?? []
  useEffect(() => { void loadLoras() }, [])
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [lora, setLora] = useState('')
  const [strength, setStrength] = useState(1)
  const save = () => {
    addMaterial({ kind, name: name.trim(), prompt: prompt.trim(), ...(lora ? { lora, strength, base: loraBase(loras.find((l) => l.name === lora)?.family ?? null) } : {}) })
    onDone()
  }
  return (
    <div className="cr-lib-form cr-mat-form">
      <input className="cr-side-search" placeholder={t('materials.name')} value={name} onChange={(e) => setName(e.target.value)} />
      <textarea
        className="cr-side-search cr-lib-desc"
        placeholder={t(kind === 'style' ? 'materials.stylePrompt' : 'materials.effectPrompt')}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
      />
      {kind === 'style' && (
        <>
          <select className="cr-side-search" value={lora} onChange={(e) => setLora(e.target.value)}>
            <option value="">{t('materials.noLora')}</option>
            {[...modelsFor('image').map((m) => [m.id, m.label]), ['', t('materials.otherLoras')]].map(([base, label]) => (
              <optgroup key={base} label={label}>
                {loras.filter((l) => (loraBase(l.family) ?? '') === base).map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
              </optgroup>
            ))}
          </select>
          {lora && (
            <label className="cr-mat-strength">
              {t('materials.strength')}
              <input type="range" min={0} max={2} step={0.05} value={strength} onChange={(e) => setStrength(Number(e.target.value))} />
              <b>{strength.toFixed(2)}</b>
            </label>
          )}
        </>
      )}
      <button className="cr-nt-apply" disabled={!name.trim() || (!prompt.trim() && !lora)} onClick={save}>{t('library.save')}</button>
    </div>
  )
}

interface Props { kind: MaterialKind; current?: string; onPick: (id: string) => void; onClose: () => void }

export function MaterialLibrary({ kind, current, onPick, onClose }: Props) {
  const { favorites, recent } = useMaterials()
  const [tab, setTab] = useState<typeof TABS[number]>('library')
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [category, setCategory] = useState('')
  const [mini, setMini] = useState(false)
  useEffect(() => { void loadMaterials() }, [])
  useEscape(onClose)
  const items = allMaterials().filter((m) => m.kind === kind)
  const pool = tab === 'favorites' ? favorites.map((id) => items.find((m) => m.id === id)) : tab === 'recent' ? recent.map((id) => items.find((m) => m.id === id)) : items
  const q = query.trim().toLowerCase()
  const list = pool.filter((m): m is Material => !!m
    && matches(m, filter)
    && (!category || (m.group ?? CATEGORY[m.id]) === category)
    && (!q || materialName(m).toLowerCase().includes(q) || m.prompt.toLowerCase().includes(q)))
  const style = kind === 'style'
  return createPortal(
    <div className={`cr-dialog-mask${mini ? ' cr-stylelib-float' : ''}`} onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`cr-dialog cr-stylelib${mini ? ' is-mini' : ''}`}>
        <div className="cr-stylelib-top">
          <div className="cr-stylelib-tabs">
            {TABS.map((k) => <button key={k} className={k === tab ? 'is-active' : ''} onClick={() => setTab(k)}>{t(k === 'library' && !style ? 'stylelib.tab.effects' : `stylelib.tab.${k}`)}</button>)}
          </div>
          <label className="cr-stylelib-search">
            <input autoFocus placeholder={t(style ? 'stylelib.search' : 'materials.searchEffect')} value={query} onChange={(e) => setQuery(e.target.value)} />
            <IconSearch />
          </label>
          <span className="cr-gen-fill" />
          <button className={`cr-chip${adding ? ' cr-chip-op' : ''}`} onClick={() => setAdding(!adding)}><IconPlus size={14} />{t('materials.new')}</button>
          <button className="cr-stylelib-x" title={t(mini ? 'shell.restore' : 'shell.minimize')} onClick={() => setMini(!mini)}>{mini ? <IconRestore /> : <IconMinimize />}</button>
          <button className="cr-stylelib-x" onClick={onClose}><IconClose size={18} /></button>
        </div>
        {adding && <NewMaterial kind={kind} onDone={() => setAdding(false)} />}
        <div className="cr-stylelib-filters cr-stylelib-cats">
          {['', ...CATEGORIES[kind]].map((c) => <button key={c} className={c === category ? 'is-active' : ''} onClick={() => setCategory(c)}>{t(`shell.category.${c || 'all'}`)}</button>)}
        </div>
        <div className="cr-stylelib-filters">
          {FILTERS.filter((k) => style || k === 'all' || k === 'mine').map((k) => (
            <button key={k} className={k === filter ? 'is-active' : ''} onClick={() => setFilter(k)}>{t(`stylelib.filter.${k}`)}</button>
          ))}
        </div>
        <div className="cr-stylelib-grid">
          {list.length === 0 && <div className="cr-side-empty">{t(tab === 'favorites' ? 'materials.noFavorites' : tab === 'recent' ? 'materials.noRecent' : 'materials.noMatch')}</div>}
          {list.map((m) => {
            const h = hue(m.id)
            const background = `radial-gradient(circle at 30% 25%, hsl(${(h + 40) % 360} 70% 62%), transparent 55%), `
              + `linear-gradient(160deg, hsl(${h} 55% 38%), hsl(${(h + 200) % 360} 45% 14%))`
            return (
              <div key={m.id} className={`cr-stylelib-card${m.id === current ? ' is-active' : ''}`} title={m.prompt}>
                <button className="cr-stylelib-preview" style={{ background }} onClick={() => onPick(m.id)}>
                  {m.preview && <img src={m.preview} alt="" loading="lazy" decoding="async" />}
                  {m.lora && <span className="cr-stylelib-badge">LoRA</span>}
                </button>
                <div className="cr-stylelib-meta">
                  <b>{materialName(m)}</b>
                  {!m.builtin && (
                    <button className="cr-mat-del" title={t('home.delete')} onClick={() => void confirmDelete(materialName(m)).then((ok) => ok && removeMaterial(m.id))}>
                      <IconClose size={12} />
                    </button>
                  )}
                  <button className={favorites.includes(m.id) ? 'is-on' : ''} title={t('materials.favorite')} onClick={() => toggleMaterialFavorite(m.id)}>
                    {favorites.includes(m.id) ? <IconStarFilled /> : <IconStar />}
                  </button>
                </div>
                <small>{!style ? m.prompt : m.lora ? modelOf(m.base ?? '')?.label ?? t('materials.otherLoras') : t('stylelib.promptOnly')}</small>
              </div>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
