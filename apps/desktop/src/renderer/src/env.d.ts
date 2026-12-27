/// <reference types="vite/client" />

type OptimizeModeId = 'basic-system' | 'basic-user'
type HistoryStatus = 'running' | 'done' | 'error' | 'cancelled'
type TaskKindId =
  | 'optimize'
  | 'iterate'
  | 'evaluate'
  | 'rewrite'
  | 'compare'
  | 'extract-variables'
  | 'image-prompt'
  | 'video-prompt'
type ReasoningLevelId = 'auto' | 'low' | 'medium' | 'high'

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
  kind: TaskKindId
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

interface ContextRow {
  id: string
  name: string
  description: string
  createdAt: number
  updatedAt: number
}

interface TemplateRow {
  id: string
  name: string
  category: string
  description: string
  mode: string
  content: string
  variables: string[]
  builtin: boolean
  createdAt: number
  updatedAt: number
}

interface FavoriteRow {
  id: string
  title: string
  content: string
  mode: string
  category: string | null
  tags: string[]
  source: string
  version: number
  createdAt: number
  updatedAt: number
}

interface DoubaoModelView {
  id: string
  key: string
  name: string
  tag: string | null
  order: number
}

interface ProviderView {
  id: string
  name: string
  group: 'domestic' | 'overseas' | 'local'
  groupLabel: string
  protocol: 'openai' | 'anthropic' | 'gemini'
  baseUrl: string
  defaultBaseUrl: string
  keyUrl: string | null
  hint: string
  requiresKey: boolean
  authHeader: 'bearer' | 'api-key'
  suggestedModels: string[]
  configured: boolean
  hasKey: boolean
  keyMask: string | null
  models: string[]
  available: string[]
}

interface ApiModelOption {
  id: string
  providerId: string
  providerName: string
  model: string
  group: 'domestic' | 'overseas' | 'local'
}

interface ModelsOverview {
  selected: string
  selectedName: string
  selectedTag: string | null
  selectedProvider: 'doubao' | 'api'
  reasoning: ReasoningLevelId
  doubao: { models: DoubaoModelView[]; updatedAt: number | null }
  providers: ProviderView[]
  apiModels: ApiModelOption[]
}

interface TestResult {
  ok: boolean
  message: string
  latencyMs: number
}

interface FetchModelsResult {
  models: string[]
  available: string[]
  live: boolean
  note: string
  overview: ModelsOverview
}

interface ContextsState {
  activeId: string | null
  contexts: ContextRow[]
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
  lastAutoDelete: { id: string; ok: boolean; at: number; desc: string | null } | null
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
  model?: string
}

interface IterateRequest {
  parentId?: string | null
  previous: string
  feedback: string
  mode: OptimizeModeId
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
  model?: string
}

interface TaskRequest {
  kind: TaskKindId
  text: string
  feedback?: string
  mode: OptimizeModeId
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
  model?: string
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
    task(req: TaskRequest): Promise<JobStartResult>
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
  models: {
    overview(): Promise<ModelsOverview>
    select(id: string): Promise<ModelsOverview>
    setReasoning(level: ReasoningLevelId): Promise<ModelsOverview>
    refreshDoubao(): Promise<ModelsOverview>
  }
  providers: {
    save(id: string, patch: { apiKey?: string; baseUrl?: string; models?: string[]; clearKey?: boolean }): Promise<ModelsOverview>
    remove(id: string): Promise<ModelsOverview>
    fetchModels(id: string, replace?: boolean): Promise<FetchModelsResult>
    test(id: string): Promise<TestResult>
  }
  contexts: {
    list(): Promise<ContextsState>
    create(name: string): Promise<ContextsState>
    switch(id: string): Promise<ContextsState>
  }
  templates: {
    list(): Promise<TemplateRow[]>
    save(t: { name: string; content: string; mode?: string; category?: string; description?: string }): Promise<TemplateRow>
    delete(id: string): Promise<{ ok: boolean; reason?: string }>
  }
  favorites: {
    list(opts?: { search?: string; limit?: number }): Promise<FavoriteRow[]>
    add(f: { title?: string; content: string; mode?: string; category?: string; tags?: string[] }): Promise<FavoriteRow>
    delete(id: string): Promise<boolean>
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