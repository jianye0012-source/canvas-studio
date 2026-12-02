import { useEffect, useState } from 'react'

import { must, send } from '../platform/gateway/api'
import { setTheme, storedTheme } from '../platform/theme'
import { desktop, systemInfo, type UpdateStatus } from './api'

interface Gallery { dir: string; source: string; mirrors: string[]; cacheBytes: number; cacheDir: string }

const UPDATE_LABEL: Record<UpdateStatus['state'], (s: UpdateStatus) => string> = {
  checking: () => '检查中…',
  available: (s) => `发现新版本 ${s.version ?? ''}`,
  'not-available': () => '已是最新版本',
  downloading: (s) => `下载中… ${s.percent ?? 0}%`,
  downloaded: (s) => `新版本 ${s.version ?? ''} 已下载，重启后安装`,
  error: (s) => `检查更新失败：${s.message ?? ''}`,
}

/** 通用: where the data lives, versions and the open-source notices. */
export function GeneralPane() {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof systemInfo>> | null>(null)
  const [note, setNote] = useState('')
  const [gallery, setGallery] = useState<Gallery | null>(null)
  const [update, setUpdate] = useState<UpdateStatus | null>(null)
  const [pick, setPick] = useState(storedTheme)
  useEffect(() => { void systemInfo().then(setInfo); void must<Gallery>('/api/gallery').then(setGallery) }, [])
  const saveGallery = async (patch: Partial<Gallery>) => {
    const next = await must<Gallery>('/api/gallery', send('PUT', patch))
    setGallery((g) => (g ? { ...g, ...next } : g))
  }
  const bridge = desktop()
  useEffect(() => (bridge?.canUpdate ? bridge.onUpdateStatus(setUpdate) : undefined), [bridge])
  const move = async () => {
    const dir = await bridge?.chooseDataDir()
    if (dir) setNote(`数据目录将改为 ${dir}，重启后生效。`)
  }
  return (
    <div className="cs-pane">
      <div className="cs-pane-head"><div><h2>通用</h2><p>项目、生成结果、渠道和对话都保存在本机的数据目录里。</p></div></div>
      <section className="cs-section">
        <h3>外观</h3>
        <div className="cs-row cs-theme">
          {([['dark', '深色'], ['light', '浅色']] as const).map(([value, label]) => (
            <button key={value} className={`cs-btn${pick === value ? ' is-active' : ''}`} onClick={() => { setTheme(value); setPick(value) }}>{label}</button>
          ))}
        </div>
      </section>
      {info && (
        <div className="cs-kv">
          <span>版本</span><b>{info.version}</b>
          <span>数据目录</span><b className="cs-path">{info.dataDir}</b>
          <span>密钥保存</span><b>{info.secretStorage === 'keychain' ? '系统钥匙串加密' : '本机加密文件'}</b>
          <span>运行环境</span><b>{info.platform} · Node {info.node}{info.electron ? ` · Electron ${info.electron}` : ' · 浏览器模式'}</b>
        </div>
      )}
      {bridge && info && (
        <div className="cs-row">
          <button className="cs-btn" onClick={() => void bridge.openPath(info.dataDir)}>打开数据目录</button>
          <button className="cs-btn" onClick={() => void move()}>更换数据目录…</button>
          <button className="cs-btn" onClick={() => void bridge.restart()}>重启应用</button>
        </div>
      )}
      {bridge?.canUpdate && (
        <div className="cs-row">
          {update?.state === 'available'
            ? <button className="cs-btn" onClick={() => void bridge.downloadUpdate()}>下载更新</button>
            : update?.state === 'downloaded'
              ? <button className="cs-btn" onClick={() => void bridge.installUpdate()}>立即重启安装</button>
              : <button className="cs-btn" onClick={() => void bridge.checkForUpdate()}>检查更新</button>}
          {update && <span className="cs-hint">{UPDATE_LABEL[update.state](update)}</span>}
        </div>
      )}
      {note && <div className="cs-note is-ok">{note}</div>}
      {gallery && (
        <section className="cs-section">
          <h3>角色造型图库</h3>
          <p className="cs-hint">姿势、服装、人像的缩略图随安装包附带，离线也能浏览；插入画布时才下载原图并缓存（已缓存 {(gallery.cacheBytes / 1048576).toFixed(1)} MB），下载不到就用缩略图。已经克隆了 ai-pose-gallery-zh 仓库的话，填写它的目录即可全部离线使用。</p>
          <div className="cs-form">
            <label><span>本地图库目录</span><input defaultValue={gallery.dir} placeholder="例如 D:\ai-pose-gallery-zh" onBlur={(e) => void saveGallery({ dir: e.target.value })} /></label>
            <label><span>下载源</span><input defaultValue={gallery.source} placeholder={gallery.mirrors[0]} onBlur={(e) => void saveGallery({ source: e.target.value })} /></label>
          </div>
          {bridge && <div className="cs-row"><button className="cs-btn" onClick={() => void bridge.openPath(gallery.cacheDir)}>打开图库缓存</button></div>}
        </section>
      )}
      <section className="cs-section">
        <h3>开源说明</h3>
        <p className="cs-hint">画布界面基于 ComfyReel（MIT，作者 Terry Jia）改造；参考图库数据来自 ai-pose-gallery-zh（图库素材版权归原作者，仅限非商业使用，按需下载不随安装包分发）。本项目以 MIT 协议发布。</p>
      </section>
    </div>
  )
}
