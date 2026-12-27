import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { AuditRow, ContextRow, FavoriteRow, HistoryRow, TemplateRow } from '../main/db'
import type { DoubaoStatus, SelfCheckItem } from '../main/doubao/driver'
import type { JobEvent, TaskKind } from '../main/optimize-service'
import type { McpStatus, RollbackResult } from '../main/mcp/server'
import type { ApiModelOption, DoubaoModelView, ModelsOverview, ProviderView, TestResult } from '../main/providers/router'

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
  model?: string
}

export interface IterateRequest {
  parentId?: string | null
  previous: string
  feedback: string
  mode: 'basic-system' | 'basic-user'
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
  model?: string
}

export interface TaskRequest {
  kind: TaskKind
  text: string
  feedback?: string
  mode: 'basic-system' | 'basic-user'
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
  model?: string
}

export interface ContextsState {
  activeId: string | null
  contexts: ContextRow[]
}

export interface FetchModelsResult {
  models: string[]
  available: string[]
  live: boolean
  note: string
  overview: ModelsOverview
}

export type {
  ApiModelOption,
  AuditRow,
  ContextRow,
  DoubaoModelView,
  FavoriteRow,
  HistoryRow,
  McpStatus,
  ModelsOverview,
  ProviderView,
  RollbackResult,
  TemplateRow,
  TestResult
}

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
    task: (req: TaskRequest): Promise<{ jobId: string; historyId: string }> => invoke('optimize:task', req),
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

  models: {
    overview: (): Promise<ModelsOverview> => invoke('models:overview'),
    select: (id: string): Promise<ModelsOverview> => invoke('models:select', id),
    setReasoning: (level: 'auto' | 'low' | 'medium' | 'high'): Promise<ModelsOverview> => invoke('models:set-reasoning', level),
    refreshDoubao: (): Promise<ModelsOverview> => invoke('models:refresh-doubao')
  },

  providers: {
    save: (
      id: string,
      patch: { apiKey?: string; baseUrl?: string; models?: string[]; clearKey?: boolean }
    ): Promise<ModelsOverview> => invoke('providers:save', id, patch),
    remove: (id: string): Promise<ModelsOverview> => invoke('providers:remove', id),
    fetchModels: (id: string, replace?: boolean): Promise<FetchModelsResult> =>
      invoke('providers:fetch-models', id, replace === true),
    test: (id: string): Promise<TestResult> => invoke('providers:test', id)
  },

  contexts: {
    list: (): Promise<ContextsState> => invoke('contexts:list'),
    create: (name: string): Promise<ContextsState> => invoke('contexts:create', name),
    switch: (id: string): Promise<ContextsState> => invoke('contexts:switch', id)
  },

  templates: {
    list: (): Promise<TemplateRow[]> => invoke('templates:list'),
    save: (t: { name: string; content: string; mode?: string; category?: string; description?: string }): Promise<TemplateRow> =>
      invoke('templates:save', t),
    delete: (id: string): Promise<{ ok: boolean; reason?: string }> => invoke('templates:delete', id)
  },

  favorites: {
    list: (opts?: { search?: string; limit?: number }): Promise<FavoriteRow[]> => invoke('favorites:list', opts),
    add: (f: { title?: string; content: string; mode?: string; category?: string; tags?: string[] }): Promise<FavoriteRow> =>
      invoke('favorites:add', f),
    delete: (id: string): Promise<boolean> => invoke('favorites:delete', id)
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