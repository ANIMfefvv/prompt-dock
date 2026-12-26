import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { AuditRow, HistoryRow } from '../main/db'
import type { DoubaoStatus, SelfCheckItem } from '../main/doubao/driver'
import type { JobEvent } from '../main/optimize-service'
import type { McpStatus, RollbackResult } from '../main/mcp/server'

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

export type { AuditRow, HistoryRow, McpStatus, RollbackResult }

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>

const api = {
  getAppInfo: (): Promise<AppInfo> => invoke('app:get-info'),

  app: {
    theme: (): Promise<'light' | 'dark'> => invoke('app:theme'),
    onTheme: (cb: (theme: 'light' | 'dark') => void): (() => void) => {
      const listener = (_e: IpcRendererEvent, theme: 'light' | 'dark'): void => cb(theme)
      ipcRenderer.on('theme:changed', listener)
      return () => ipcRenderer.removeListener('theme:changed', listener)
    }
  },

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
    list: (opts?: { limit?: number; offset?: number; contextId?: string }): Promise<HistoryRow[]> =>
      invoke('history:list', opts),
    get: (id: string): Promise<HistoryRow | null> => invoke('history:get', id),
    delete: (id: string): Promise<boolean> => invoke('history:delete', id)
  },

  settings: {
    getAll: (): Promise<Record<string, unknown>> => invoke('settings:get'),
    set: (key: string, value: unknown): Promise<Record<string, unknown>> => invoke('settings:set', key, value)
  },

  mcp: {
    status: (): Promise<McpStatus> => invoke('mcp:status'),
    setEnabled: (enabled: boolean): Promise<McpStatus> => invoke('mcp:set-enabled', enabled),
    setPort: (port: number): Promise<McpStatus> => invoke('mcp:set-port', port),
    restart: (): Promise<McpStatus> => invoke('mcp:restart'),
    regenerateToken: (): Promise<McpStatus> => invoke('mcp:regenerate-token'),
    auditList: (opts?: { limit?: number; offset?: number }): Promise<AuditRow[]> => invoke('mcp:audit-list', opts),
    auditClear: (): Promise<boolean> => invoke('mcp:audit-clear'),
    rollback: (auditId: string): Promise<RollbackResult> => invoke('mcp:rollback', auditId)
  }
}

contextBridge.exposeInMainWorld('promptdock', api)

export type PromptDockApi = typeof api