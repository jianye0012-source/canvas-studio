import { contextBridge, ipcRenderer } from 'electron'

/** What the page may ask of the desktop shell (src/settings/api.ts `desktop()`). */
contextBridge.exposeInMainWorld('desktop', {
  openPath: (path: string) => ipcRenderer.invoke('desktop:openPath', path),
  openExternal: (url: string) => ipcRenderer.invoke('desktop:openExternal', url),
  chooseDataDir: () => ipcRenderer.invoke('desktop:chooseDataDir'),
  restart: () => ipcRenderer.invoke('desktop:restart'),
  version: process.env.npm_package_version ?? '',
  canUpdate: !process.defaultApp,
  checkForUpdate: () => ipcRenderer.invoke('desktop:checkForUpdate'),
  downloadUpdate: () => ipcRenderer.invoke('desktop:downloadUpdate'),
  installUpdate: () => ipcRenderer.invoke('desktop:installUpdate'),
  onUpdateStatus: (cb: (status: unknown) => void) => {
    const listener = (_e: unknown, status: unknown) => cb(status)
    ipcRenderer.on('update:status', listener)
    return () => ipcRenderer.removeListener('update:status', listener)
  },
})
