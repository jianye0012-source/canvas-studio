import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import { fork, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { startServer, type RunningServer } from '../server/index'
import { sameOrigin } from '../src/platform/url'
import { fileSecretBox, keychainSecretBox } from '../server/secrets'

/**
 * The desktop shell: starts the local server on this machine only, opens the canvas in its own window, and keeps the data folder
 * the user picked. There is no external browser to install.
 */

const PORT = Number(process.env.CANVAS_PORT ?? 8189)
const root = app.isPackaged ? process.resourcesPath : join(__dirname, '..', '..')
const appDir = app.isPackaged ? app.getAppPath() : join(__dirname, '..', '..')
const launcherFile = () => join(app.getPath('userData'), 'launcher.json')

interface LauncherPrefs { dataDir?: string; bounds?: { width: number; height: number; x?: number; y?: number }; maximized?: boolean }

function prefs(): LauncherPrefs {
  try { return JSON.parse(readFileSync(launcherFile(), 'utf8')) as LauncherPrefs } catch { return {} }
}

function savePrefs(next: LauncherPrefs) {
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(launcherFile(), JSON.stringify({ ...prefs(), ...next }, null, 2))
}

/** Windows portable copies keep their data beside the app when a "data" folder is there; otherwise the user's app data folder. */
function dataDir(): string {
  const chosen = prefs().dataDir
  if (chosen) return chosen
  if (process.platform === 'win32' && app.isPackaged) {
    const portable = join(join(process.execPath, '..'), 'data')
    if (existsSync(portable)) return portable
  }
  return join(app.getPath('userData'), 'data')
}

function ffmpegBinary(): string {
  try {
    // ffmpeg-static points into app.asar; the binary itself is unpacked next to it
    const path = (require('ffmpeg-static') as string) ?? 'ffmpeg'
    return path.replace('app.asar', 'app.asar.unpacked')
  } catch {
    return 'ffmpeg'
  }
}

let server: RunningServer | null = null
let main: BrowserWindow | null = null
let kuanyanProcess: ChildProcess | null = null

const KUANYAN_PORT = 4175

/** 款研 (a separate zero-dependency tool, vendored into dist/kuanyan) runs as its own HTTP server; this just makes
 * sure it's running alongside the canvas, same as the main server, instead of the user starting it by hand.
 * Best-effort only: failures here must never stop the canvas itself from starting. */
async function startKuanyan(data: string) {
  try {
    const src = existsSync(join(appDir, 'dist', 'kuanyan', 'tool', 'local.mjs')) ? join(appDir, 'dist', 'kuanyan') : join(appDir, 'kuanyan')
    if (!existsSync(join(src, 'tool', 'local.mjs'))) return
    const already = await fetch(`http://127.0.0.1:${KUANYAN_PORT}/api/state`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok).catch(() => false)
    if (already) return
    const runDir = join(data, 'kuanyan')
    mkdirSync(runDir, { recursive: true })
    for (const entry of ['tool', 'brands-seed.json', '.openai', 'package.json', '启动选款工具.cmd']) {
      const from = join(src, entry)
      if (existsSync(from)) cpSync(from, join(runDir, entry), { recursive: true })
    }
    kuanyanProcess = fork(join(runDir, 'tool', 'local.mjs'), [], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', KUANYAN_PORT: String(KUANYAN_PORT) },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    })
    kuanyanProcess.stdout?.on('data', (d) => console.log('[kuanyan]', String(d).trim()))
    kuanyanProcess.stderr?.on('data', (d) => console.error('[kuanyan]', String(d).trim()))
    kuanyanProcess.on('exit', (code) => { if (code) console.error('[kuanyan] exited', code); kuanyanProcess = null })
  } catch (e) {
    console.error('[kuanyan] failed to start', e)
  }
}

async function boot() {
  const data = dataDir()
  const secrets = keychainSecretBox(safeStorage, fileSecretBox((mkdirSync(data, { recursive: true }), data)))
  const web = join(appDir, 'dist')
  const options = {
    dataDir: data,
    resourcesDir: root,
    webDir: existsSync(join(web, 'index.html')) ? web : undefined,
    host: '127.0.0.1',
    version: app.getVersion(),
    ffmpeg: ffmpegBinary(),
  }
  try {
    server = await startServer({ ...options, port: PORT }, secrets)
  } catch {
    // another program holds the port: take any free one
    server = await startServer({ ...options, port: 0 }, secrets)
  }
  void startKuanyan(data)
}

let kuanyanWindow: BrowserWindow | null = null

/** 款研's own full workbench, kept inside the app rather than handed to the system browser. */
function openKuanyanWindow(url: string) {
  if (kuanyanWindow && !kuanyanWindow.isDestroyed()) {
    kuanyanWindow.focus()
    return
  }
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 960,
    minHeight: 600,
    title: '款研',
    autoHideMenuBar: true,
    backgroundColor: '#f4f3ee',
    icon: join(root, process.platform === 'win32' ? 'resources/icon.ico' : 'resources/icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false },
  })
  const kuanyanOrigin = `http://127.0.0.1:${KUANYAN_PORT}`
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:/.test(target) && !sameOrigin(target, kuanyanOrigin)) void shell.openExternal(target)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, target) => {
    if (!sameOrigin(target, kuanyanOrigin)) {
      e.preventDefault()
      if (/^https?:/.test(target)) void shell.openExternal(target)
    }
  })
  win.on('closed', () => { kuanyanWindow = null })
  void win.loadURL(url)
  kuanyanWindow = win
}

/**
 * Closing the main window waits for the page to save: the last request of a big canvas is more than a
 * page unload may carry, and the window would be gone before the answer.
 */
function holdForSave(win: BrowserWindow) {
  let closing = false
  win.on('close', (e) => {
    if (closing) return
    e.preventDefault()
    closing = true
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      ipcMain.removeListener('app:close-ready', finish)
      win.destroy()
    }
    const timer = setTimeout(finish, 3000)
    ipcMain.once('app:close-ready', finish)
    win.webContents.once('destroyed', finish)
    try { win.webContents.send('app:before-close') } catch { finish() }
  })
}

function openWindow(url: string, main = false): BrowserWindow {
  const saved = prefs()
  const win = new BrowserWindow({
    width: saved.bounds?.width ?? 1440,
    height: saved.bounds?.height ?? 900,
    ...(main && saved.bounds?.x !== undefined ? { x: saved.bounds.x, y: saved.bounds.y } : {}),
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#141414',
    title: '画布工作台',
    autoHideMenuBar: true,
    icon: join(root, process.platform === 'win32' ? 'resources/icon.ico' : 'resources/icon.png'),
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: false, spellcheck: false },
  })
  if (main && saved.maximized) win.maximize()
  const origin = new URL(server!.origin).origin
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    // a prefix test would accept http://this-host@evil.example: compare the parsed origins instead
    if (sameOrigin(target, origin)) {
      openWindow(target)
      return { action: 'deny' }
    }
    if (target.startsWith(`http://127.0.0.1:${KUANYAN_PORT}/`)) {
      openKuanyanWindow(target)
      return { action: 'deny' }
    }
    if (/^https?:/.test(target)) void shell.openExternal(target)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, target) => {
    if (!sameOrigin(target, origin)) {
      e.preventDefault()
      if (/^https?:/.test(target)) void shell.openExternal(target)
    }
  })
  if (main) holdForSave(win)
  if (main) {
    const remember = () => {
      if (win.isDestroyed()) return
      savePrefs({ maximized: win.isMaximized(), ...(win.isMaximized() ? {} : { bounds: win.getBounds() }) })
    }
    win.on('close', remember)
  }
  void win.loadURL(url)
  return win
}

ipcMain.handle('desktop:openPath', (_e, path: string) => shell.openPath(path))
ipcMain.handle('desktop:openExternal', (_e, url: string) => (/^https?:/.test(url) ? shell.openExternal(url) : undefined))
ipcMain.handle('desktop:chooseDataDir', async () => {
  const res = await dialog.showOpenDialog({ title: '选择数据目录', properties: ['openDirectory', 'createDirectory'] })
  if (res.canceled || !res.filePaths[0]) return null
  savePrefs({ dataDir: res.filePaths[0] })
  return res.filePaths[0]
})
ipcMain.handle('desktop:restart', () => {
  app.relaunch()
  app.exit(0)
})

type UpdateStatus = { state: 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error'; version?: string; percent?: number; message?: string }

function sendUpdateStatus(status: UpdateStatus) {
  main?.webContents.send('update:status', status)
}

if (app.isPackaged) {
  autoUpdater.autoDownload = false
  autoUpdater.on('checking-for-update', () => sendUpdateStatus({ state: 'checking' }))
  autoUpdater.on('update-available', (info) => sendUpdateStatus({ state: 'available', version: info.version }))
  autoUpdater.on('update-not-available', () => sendUpdateStatus({ state: 'not-available' }))
  autoUpdater.on('download-progress', (p) => sendUpdateStatus({ state: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (info) => sendUpdateStatus({ state: 'downloaded', version: info.version }))
  autoUpdater.on('error', (e) => sendUpdateStatus({ state: 'error', message: e.message }))
}

ipcMain.handle('desktop:checkForUpdate', () => (app.isPackaged ? autoUpdater.checkForUpdates() : undefined))
ipcMain.handle('desktop:downloadUpdate', () => (app.isPackaged ? autoUpdater.downloadUpdate() : undefined))
ipcMain.handle('desktop:installUpdate', () => (app.isPackaged ? autoUpdater.quitAndInstall() : undefined))

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (!main) return
    if (main.isMinimized()) main.restore()
    main.focus()
  })
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    try {
      await boot()
    } catch (e) {
      dialog.showErrorBox('画布工作台无法启动', `本地服务没有启动：${e instanceof Error ? e.message : String(e)}`)
      app.exit(1)
      return
    }
    main = openWindow(`${server!.origin}/`, true)
    main.on('closed', () => { main = null })
    main.webContents.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))) main?.webContents.toggleDevTools()
    })
  })
  app.on('window-all-closed', () => app.quit())
  let stopping = false
  // wait for the server to stop its tasks and close the database before quitting: otherwise a finishing task writes to a closed db
  app.on('before-quit', (e) => {
    if (stopping) return
    stopping = true
    e.preventDefault()
    const done = () => { kuanyanProcess?.kill(); app.quit() }
    const closing = server?.close() ?? Promise.resolve()
    void Promise.race([closing, new Promise((r) => setTimeout(r, 4000))]).finally(done)
  })
}
