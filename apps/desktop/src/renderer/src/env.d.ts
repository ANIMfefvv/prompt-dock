/// <reference types="vite/client" />

type OptimizeModeId = 'basic-system' | 'basic-user'
type HistoryStatus = 'running' | 'done' | 'error' | 'cancelled'

interface AppInfo {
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

interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

interface HistoryRow {
  id: string
  parentId: string | null
  contextId: string | null
  kind: 'optimize' | 'iterate'
  mode: string
  input: string
  feedback: string | null
  output: string
  status: HistoryStatus
  error: string | null
  provider: string
  model: string | null
  durationMs: number | null
  createdAt: number
  updatedAt: number
}

interface JobEvent {
  jobId: string
  type: 'created' | 'status' | 'delta' | 'done' | 'error' | 'cancelled'
  history?: HistoryRow
  status?: string
  delta?: string
  text?: string
  message?: string
}

interface DoubaoProbeLite {
  href: string
  title: string
  readyState: string
  input: { found: boolean; via: string | null; tag?: string }
  send: { found: boolean; via: string | null }
  stop: { found: boolean; via: string | null }
  newChat: { found: boolean; via: string | null }
  login: { found: boolean; via: string | null }
  reply: { count: number; via: string | null; tail: string }
}

interface DoubaoStatus {
  viewCreated: boolean
  loaded: boolean
  url: string
  title: string
  loggedIn: boolean
  loginBy: 'input' | 'cookie' | 'login-button' | 'unknown'
  visible: boolean
  loadError: string | null
  probe: DoubaoProbeLite | null
  selectorsVersion: number
  selectorsSource: 'user' | 'default'
}

interface SelfCheckItem {
  name: string
  ok: boolean
  via: string | null
  note: string
}

interface RunRequest {
  text: string
  mode: OptimizeModeId
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
}

interface IterateRequest {
  parentId?: string | null
  previous: string
  feedback: string
  mode: OptimizeModeId
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
}

interface JobStartResult {
  jobId: string
  historyId: string
}

interface AuditRow {
  id: string
  ts: number
  tool: string
  argsSummary: string | null
  resultSummary: string | null
  ok: boolean
  error: string | null
  durationMs: number | null
  rolledBack: boolean
  hasSnapshot: boolean
}

interface McpStatus {
  enabled: boolean
  running: boolean
  port: number
  url: string
  token: string
  since: number | null
  error: string | null
  toolCount: number
}

interface RollbackResult {
  ok: boolean
  message: string
}

interface PromptDockApi {
  getAppInfo(): Promise<AppInfo>
  app: {
    theme(): Promise<'light' | 'dark'>
    onTheme(cb: (theme: 'light' | 'dark') => void): () => void
  }
  doubao: {
    status(): Promise<DoubaoStatus>
    show(bounds: Bounds): Promise<DoubaoStatus>
    hide(): Promise<boolean>
    setBounds(bounds: Bounds): Promise<boolean>
    reload(): Promise<DoubaoStatus>
    clearSession(): Promise<DoubaoStatus>
    selfCheck(): Promise<SelfCheckItem[]>
  }
  optimize: {
    run(req: RunRequest): Promise<JobStartResult>
    iterate(req: IterateRequest): Promise<JobStartResult>
    cancel(jobId: string): Promise<boolean>
    onEvent(cb: (ev: JobEvent) => void): () => void
  }
  history: {
    list(opts?: { limit?: number; offset?: number; contextId?: string }): Promise<HistoryRow[]>
    get(id: string): Promise<HistoryRow | null>
    delete(id: string): Promise<boolean>
  }
  settings: {
    getAll(): Promise<Record<string, unknown>>
    set(key: string, value: unknown): Promise<Record<string, unknown>>
  }
  mcp: {
    status(): Promise<McpStatus>
    setEnabled(enabled: boolean): Promise<McpStatus>
    setPort(port: number): Promise<McpStatus>
    restart(): Promise<McpStatus>
    regenerateToken(): Promise<McpStatus>
    auditList(opts?: { limit?: number; offset?: number }): Promise<AuditRow[]>
    auditClear(): Promise<boolean>
    rollback(auditId: string): Promise<RollbackResult>
  }
}

interface Window {
  promptdock: PromptDockApi
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}