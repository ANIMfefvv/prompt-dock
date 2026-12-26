import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { HistoryRow } from '../main/db'
import type { DoubaoStatus, SelfCheckItem } from '../main/doubao/driver'
import type { JobEvent } from '../main/optimize-service'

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
  dataDir: string
  dbPath: string
  selectorsPath: string
}

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface RunRequest {
  text: string
  mode: 'basic-system' | 'basic-user'
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
}

export interface IterateRequest {
  parentId?: string | null
  previous: string
  feedback: string
  mode: 'basic-system' | 'basic-user'
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
}

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>

const api = {
  getAppInfo: (): Promise<AppInfo> => invoke('app:get-info'),

  doubao: {
    status: (): Promise<DoubaoStatus> => invoke('doubao:status'),
    show: (bounds: Bounds): Promise<DoubaoStatus> => invoke('doubao:show', bounds),
    hide: (): Promise<boolean> => invoke('doubao:hide'),
    setBounds: (bounds: Bounds): Promise<boolean> => invoke('doubao:set-bounds', bounds),
    reload: (): Promise<DoubaoStatus> => invoke('doubao:reload'),
    clearSession: (): Promise<DoubaoStatus> => invoke('doubao:clear-session'),
    selfCheck: (): Promise<SelfCheckItem[]> => invoke('doubao:self-check')
  },

  optimize: {
    run: (req: RunRequest): Promise<{ jobId: string; historyId: string }> => invoke('optimize:run', req),
    iterate: (req: IterateRequest): Promise<{ jobId: string; historyId: string }> => invoke('optimize:iterate', req),
    cancel: (jobId: string): Promise<boolean> => invoke('optimize:cancel', jobId),
    onEvent: (cb: (ev: JobEvent) => void): (() => void) => {
      const listener = (_e: IpcRendererEvent, ev: JobEvent): void => cb(ev)
      ipcRenderer.on('optimize:event', listener)
      return () => ipcRenderer.removeListener('optimize:event', listener)
    }
  },

  history: {
    list: (opts?: { limit?: number; offset?: number }): Promise<HistoryRow[]> => invoke('history:list', opts),
    get: (id: string): Promise<HistoryRow | null> => invoke('history:get', id),
    delete: (id: string): Promise<boolean> => invoke('history:delete', id)
  },

  settings: {
    getAll: (): Promise<Record<string, unknown>> => invoke('settings:get'),
    set: (key: string, value: unknown): Promise<Record<string, unknown>> => invoke('settings:set', key, value)
  }
}

contextBridge.exposeInMainWorld('promptdock', api)

export type PromptDockApi = typeof api