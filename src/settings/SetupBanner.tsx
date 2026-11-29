import { useEffect, useState } from 'react'

import { listChannels } from './api'
import { openSettings } from './open'

/** On the home page until a channel with models exists: the first thing to set up. */
export function SetupBanner() {
  const [state, setState] = useState<'checking' | 'none' | 'ok'>('checking')
  useEffect(() => {
    void listChannels().then((r) => setState(r.channels.some((c) => c.enabled && c.models.some((m) => m.enabled)) ? 'ok' : 'none')).catch(() => setState('ok'))
  }, [])
  if (state !== 'none') return null
  return (
    <div className="cs-banner">
      <div>
        <b>先添加一个模型渠道</b>
        <span>画布上的出图、视频、配音和 Agent 都调用你自己配置的模型服务。填写接口地址和密钥，测试后就能拉取模型。</span>
      </div>
      <button className="cs-btn is-primary" onClick={() => openSettings('channels')}>去添加</button>
    </div>
  )
}
