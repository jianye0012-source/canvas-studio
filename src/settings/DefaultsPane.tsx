import { useEffect, useMemo, useState } from 'react'

import { loadModels } from '../generation/models'
import { KIND_LABEL, listChannels, saveDefaults, SLOT_KIND, type Channel } from './api'

interface Slot {
  slot: string
  label: string
  /** what breaks without it */
  desc: string
  /** every feature that calls this slot, so you can tell what a missing model costs you */
  uses: string
  need: 'core' | 'optional' | 'builtin'
}

const SLOTS: Slot[] = [
  { slot: 'image', label: '图片生成', need: 'core', desc: '文生图', uses: '图片节点（不连参考图时）、剧本一键生成角色图/场景图/道具图' },
  { slot: 'imageEdit', label: '图片编辑', need: 'core', desc: '任何带输入图的图片任务', uses: '图生图，以及人像质感调节、情绪调节、打光、多角度、全景、九宫格、高清、扩图、重绘、擦除、抠图、裁剪特写、元素编辑、图层分离、改文字、一键补齐、样机合成；3D 导演台的「渲染成画面」' },
  { slot: 'text', label: '文字', need: 'core', desc: '写作与改写', uses: '剧本生成、分镜脚本、提示词优化、批量优化提示词、导演级提示词、翻译提示词、智能生成描述' },
  { slot: 'vision', label: '看图', need: 'core', desc: '读图、定位画面里的东西', uses: '逐帧拉片、元素编辑与图层分离的自动识别、情绪调节的人脸识别、智能去字幕、主体消除/修改/替换的目标定位、AI 识图导入导演台' },
  { slot: 'agent', label: 'Agent', need: 'optional', desc: '必须支持工具调用（function calling）', uses: '画布 Agent 聊天面板；不支持工具调用的模型只会聊天、不会动手' },
  { slot: 'video', label: '视频', need: 'optional', desc: '出视频', uses: '视频节点全部模式、片段重拍、智能续写、生成正片、视频转绘、主体替换、智能抠像、创意片头' },
  { slot: 'speech', label: '配音', need: 'optional', desc: '文字转语音', uses: '音频节点的配音、剧本一键生成配音、角色音色试听' },
  { slot: 'music', label: '音乐', need: 'optional', desc: '配乐和歌曲', uses: '音频节点的音乐；没有音效模型时也用它兜底' },
  { slot: 'sfx', label: '音效', need: 'optional', desc: '环境声、拟音', uses: '音频节点的音效' },
  { slot: 'transcribe', label: '语音识别', need: 'optional', desc: '把说话转成文字', uses: '智能剪辑的字幕与采访整理、逐帧拉片里的台词、视频台词识别' },
  { slot: 'depth', label: '深度', need: 'builtin', desc: '不选也能用，内置本机模型 Depth Anything V2', uses: '3D 导演台「全景图转 3D 场景」、视频深度动作捕捉' },
]

const NEED_LABEL: Record<Slot['need'], string> = { core: '必备', optional: '按需', builtin: '可不配' }

/** 默认模型: which model each function uses when a node keeps its model on "default". */
export function DefaultsPane() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [defaults, setDefaults] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => { void listChannels().then((r) => { setChannels(r.channels); setDefaults(r.defaults) }) }, [])

  const optionsOf = useMemo(() => (slot: string) => {
    const kind = SLOT_KIND[slot]
    return channels.filter((c) => c.enabled).flatMap((c) => c.models
      .filter((m) => m.enabled && (m.kinds.includes(kind) || (slot === 'imageEdit' && m.kinds.includes('image')) || (slot === 'sfx' && m.kinds.includes('music'))))
      .map((m) => ({ ref: `${c.id}::${m.id}`, label: `${c.name} · ${m.label || m.id}` })))
  }, [channels])

  const save = async (next: Record<string, string>) => {
    setDefaults(await saveDefaults(next))
    void loadModels()
  }

  const pick = async (slot: string, ref: string) => {
    const next = { ...defaults, [slot]: ref }
    if (!ref) delete next[slot]
    await save(next)
    setSaved(slot)
    setTimeout(() => setSaved(''), 1500)
  }

  /** Writes a real model into every slot that has one and isn't already set to something usable. */
  const autoAssign = async () => {
    const next = { ...defaults }
    let filled = 0
    let fixed = 0
    for (const { slot } of SLOTS) {
      const list = optionsOf(slot)
      if (!list.length) continue
      const current = next[slot]
      if (current && list.some((o) => o.ref === current)) continue
      if (current) fixed++
      else filled++
      next[slot] = list[0].ref
    }
    await save(next)
    setNote(filled || fixed
      ? `已分配 ${filled} 项${fixed ? `，并换掉 ${fixed} 项已失效的` : ''}。其余没有可用模型，或你已经选过了。`
      : '没有需要分配的：每一项要么已经选好，要么没有可用模型。')
    setTimeout(() => setNote(''), 6000)
  }

  const missing = SLOTS.filter((s) => s.need === 'core' && !optionsOf(s.slot).length)
  const stale = SLOTS.filter((s) => defaults[s.slot] && !optionsOf(s.slot).some((o) => o.ref === defaults[s.slot]))

  return (
    <div className="cs-pane">
      <div className="cs-pane-head">
        <div>
          <h2>默认模型</h2>
          <p>画布节点的模型选“默认”时用这里的模型。没有指定时，自动用第一个能做这件事的已启用模型。</p>
        </div>
      </div>

      <div className="cs-row">
        <button className="cs-btn" onClick={() => void autoAssign()}>一键自动分配</button>
        <span className="cs-hint">把每一项都填上一个确实可用的模型；已经选好的不动。</span>
      </div>
      {note && <div className="cs-note is-ok">{note}</div>}
      {stale.length > 0 && (
        <div className="cs-note is-warn">
          有 {stale.length} 项选的模型已经不在可用列表里（渠道停用、模型下架或改了名），用到时会报错。受影响：{stale.map((s) => s.label).join('、')}。点「一键自动分配」可换成可用的。
        </div>
      )}
      {missing.length > 0 && (
        <div className="cs-note">
          还缺必备能力：{missing.map((s) => s.label).join('、')}。去「模型渠道」添加能做这些的模型，或在已有渠道里给模型勾上对应的能力类型。
        </div>
      )}

      <div className="cs-defaults">
        {SLOTS.map(({ slot, label, desc, uses, need }) => {
          const list = optionsOf(slot)
          const isStale = !!defaults[slot] && !list.some((o) => o.ref === defaults[slot])
          return (
            <label key={slot} className="cs-default">
              <span>
                <b>{label}<em className={`cs-need is-${need}`}>{NEED_LABEL[need]}</em></b>
                <small>{desc}</small>
                <small className="cs-uses">用于：{uses}</small>
              </span>
              <select className={isStale ? 'is-stale' : ''} value={isStale ? '' : (defaults[slot] ?? '')} onChange={(e) => void pick(slot, e.target.value)}>
                <option value="">{list.length ? `自动（${list[0].label}）` : `没有可用的${KIND_LABEL[SLOT_KIND[slot]]}模型`}</option>
                {list.map((o) => <option key={o.ref} value={o.ref}>{o.label}</option>)}
              </select>
              {isStale && <small className="cs-note is-warn">原来选的模型已不可用</small>}
              {saved === slot && <small className="cs-note is-ok">已保存</small>}
            </label>
          )
        })}
      </div>
    </div>
  )
}
