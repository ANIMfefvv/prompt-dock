import { contextBridge, ipcRenderer } from 'electron'

export interface AppInfo {
  name: string
  version: string
  phase: string
  phaseLabel: string
  electron: string
  chromium: string
  node: string
  platform: string
  arch: string
}

const api = {
  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:get-info')
}

contextBridge.exposeInMainWorld('promptdock', api)

export type PromptDockApi = typeof api