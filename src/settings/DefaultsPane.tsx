import { useEffect, useState } from 'react'

import { loadModels } from '../generation/models'
import { KIND_LABEL, listChannels, saveDefaults, SLOT_KIND, type Channel } from './api'

const SLOTS: [string, string, string][] = [
  ['text', '文字', '剧本、提示词优化、描述等写作'],
  ['vision', '看图', '读图写描述、找人脸和物体位置（识别型工具会用到）'],
  ['agent', 'Agent', '聊天面板里的内置 Agent；需要支持工具调用'],
  ['image', '图片生成', '文生图'],
  ['imageEdit', '图片编辑', '图生图和擦除、扩图、打光、多角度、抠图等工具'],
  ['video', '视频', '文生视频、图生视频、首尾帧、续写'],
  ['speech', '配音', '文字转语音'],
  ['music', '音乐', '配乐和歌曲'],
  ['sfx', '音效', '没有专门的音效模型时用音乐模型'],
  ['transcribe', '语音识别', '字幕、台词识别'],
  ['depth', '深度', '3D 导演台“全景图转 3D 场景”；不选时用内置的本机模型（Depth Anything V2）'],
]

/** 默认模型: which model each function uses when a node keeps its model on "default". */
export function DefaultsPane() {
  const [channels, setChannels] = useState<Channel[]>([])
  const [defaults, setDefaults] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState('')
  useEffect(() => { void listChannels().then((r) => { setChannels(r.channels); setDefaults(r.defaults) }) }, [])
  const options = (slot: string) => {
    const kind = SLOT_KIND[slot]
    return channels.filter((c) => c.enabled).flatMap((c) => c.models.filter((m) => m.enabled && (m.kinds.includes(kind) || (slot === 'imageEdit' && m.kinds.includes('image')) || (slot === 'sfx' && m.kinds.includes('music')))).map((m) => ({ ref: `${c.id}::${m.id}`, label: `${c.name} · ${m.label || m.id}` })))
  }
  const pick = async (slot: string, ref: string) => {
    const next = { ...defaults, [slot]: ref }
    if (!ref) delete next[slot]
    setDefaults(await saveDefaults(next))
    setSaved(slot)
    setTimeout(() => setSaved(''), 1500)
    void loadModels()
  }
  return (
    <div className="cs-pane">
      <div className="cs-pane-head"><div><h2>默认模型</h2><p>画布节点的模型选“默认”时用这里的模型。没有指定时，自动用第一个能做这件事的已启用模型。</p></div></div>
      <div className="cs-defaults">
        {SLOTS.map(([slot, label, desc]) => {
          const list = options(slot)
          return (
            <label key={slot} className="cs-default">
              <span><b>{label}</b><small>{desc}</small></span>
              <select value={defaults[slot] ?? ''} onChange={(e) => void pick(slot, e.target.value)}>
                <option value="">{list.length ? `自动（${list[0].label}）` : `没有可用的${KIND_LABEL[SLOT_KIND[slot]]}模型`}</option>
                {list.map((o) => <option key={o.ref} value={o.ref}>{o.label}</option>)}
              </select>
              {saved === slot && <small className="cs-note is-ok">已保存</small>}
            </label>
          )
        })}
      </div>
    </div>
  )
}
