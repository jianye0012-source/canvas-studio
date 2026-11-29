import { contextBridge, ipcRenderer } from 'electron'

/** What the page may ask of the desktop shell (src/settings/api.ts `desktop()`). */
contextBridge.exposeInMainWorld('desktop', {
  openPath: (path: string) => ipcRenderer.invoke('desktop:openPath', path),
  openExternal: (url: string) => ipcRenderer.invoke('desktop:openExternal', url),
  chooseDataDir: () => ipcRenderer.invoke('desktop:chooseDataDir'),
  restart: () => ipcRenderer.invoke('desktop:restart'),
  version: process.env.npm_package_version ?? '',
})
