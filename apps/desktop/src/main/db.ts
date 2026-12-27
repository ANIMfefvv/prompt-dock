import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { BUILTIN_TEMPLATES, extractVariables } from '@promptdock/core'

export type HistoryStatus = 'running' | 'done' | 'error' | 'cancelled'

/** 历史记录的任务类型（v0.3.1 起包含工作台的 8 个功能入口） */
export type HistoryKind =
  | 'optimize'
  | 'iterate'
  | 'evaluate'
  | 'rewrite'
  | 'compare'
  | 'extract-variables'
  | 'image-prompt'
  | 'video-prompt'

export interface HistoryRow {
  id: string
  parentId: string | null
  contextId: string | null
  kind: HistoryKind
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

export interface FavoriteRow {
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

export interface TemplateRow {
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

export interface ContextRow {
  id: string
  name: string
  description: string
  createdAt: number
  updatedAt: number
}

export interface AuditRow {
  id: string
  ts: number
  tool: string
  argsSummary: string | null
  resultSummary: string | null
  ok: boolean
  error: string | null
  durationMs: number | null
  rolledBack: boolean
  /** 是否带有可回滚的快照（列表里不返回快照正文） */
  hasSnapshot: boolean
}

export interface AuditFullRow extends AuditRow {
  snapshot: string | null
}

/** 写操作快照：用于 MCP 写工具的“一键回滚” */
export interface WriteSnapshot {
  table: 'favorites' | 'templates' | 'contexts' | 'settings'
  op: 'create' | 'update' | 'delete'
  id: string
  /** update/delete 前的整行（create 时为 null） */
  before: Record<string, unknown> | null
}

interface RawHistory {
  id: string
  parent_id: string | null
  context_id: string | null
  kind: string
  mode: string
  input: string
  feedback: string | null
  output: string
  status: string
  error: string | null
  provider: string
  model: string | null
  duration_ms: number | null
  created_at: number
  updated_at: number
}

interface RawFavorite {
  id: string
  title: string
  content: string
  mode: string
  category: string | null
  tags: string
  source: string
  version: number
  created_at: number
  updated_at: number
}

interface RawTemplate {
  id: string
  name: string
  category: string
  description: string
  mode: string
  content: string
  variables: string
  builtin: number
  created_at: number
  updated_at: number
}

interface RawContext {
  id: string
  name: string
  description: string
  created_at: number
  updated_at: number
}

interface RawAudit {
  id: string
  ts: number
  tool: string
  args_summary: string | null
  result_summary: string | null
  ok: number
  error: string | null
  duration_ms: number | null
  snapshot: string | null
  rolled_back: number
}

function toHistory(r: RawHistory): HistoryRow {
  return {
    id: r.id,
    parentId: r.parent_id,
    contextId: r.context_id ?? null,
    kind: r.kind as HistoryRow['kind'],
    mode: r.mode,
    input: r.input,
    feedback: r.feedback,
    output: r.output,
    status: r.status as HistoryStatus,
    error: r.error,
    provider: r.provider,
    model: r.model,
    durationMs: r.duration_ms,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }
}

function parseJsonArray(s: string | null | undefined): string[] {
  if (!s) return []
  try {
    const v = JSON.parse(s)
    return Array.isArray(v) ? v.map((x) => String(x)) : []
  } catch {
    return []
  }
}

function toFavorite(r: RawFavorite): FavoriteRow {
  return {
    id: r.id,
    title: r.title,
    content: r.content,
    mode: r.mode,
    category: r.category,
    tags: parseJsonArray(r.tags),
    source: r.source,
    version: r.version,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }
}

function toTemplate(r: RawTemplate): TemplateRow {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    description: r.description,
    mode: r.mode,
    content: r.content,
    variables: parseJsonArray(r.variables),
    builtin: !!r.builtin,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }
}

function toContext(r: RawContext): ContextRow {
  return { id: r.id, name: r.name, description: r.description, createdAt: r.created_at, updatedAt: r.updated_at }
}

function toAudit(r: RawAudit): AuditRow {
  return {
    id: r.id,
    ts: r.ts,
    tool: r.tool,
    argsSummary: r.args_summary,
    resultSummary: r.result_summary,
    ok: !!r.ok,
    error: r.error,
    durationMs: r.duration_ms,
    rolledBack: !!r.rolled_back,
    hasSnapshot: !!r.snapshot
  }
}

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY,
  parent_id TEXT,
  context_id TEXT,
  kind TEXT NOT NULL DEFAULT 'optimize',
  mode TEXT NOT NULL,
  input TEXT NOT NULL,
  feedback TEXT,
  output TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'running',
  error TEXT,
  provider TEXT NOT NULL,
  model TEXT,
  duration_ms INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_created ON history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_parent ON history(parent_id);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS favorites (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'basic-user',
  category TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL DEFAULT 'ui',
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_favorites_updated ON favorites(updated_at DESC);
CREATE TABLE IF NOT EXISTS favorite_categories (
  name TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS favorite_tags (
  name TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '通用',
  description TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'basic-user',
  content TEXT NOT NULL,
  variables TEXT NOT NULL DEFAULT '[]',
  builtin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS contexts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS mcp_audit (
  id TEXT PRIMARY KEY,
  ts INTEGER NOT NULL,
  tool TEXT NOT NULL,
  args_summary TEXT,
  result_summary TEXT,
  ok INTEGER NOT NULL DEFAULT 1,
  error TEXT,
  duration_ms INTEGER,
  snapshot TEXT,
  rolled_back INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON mcp_audit(ts DESC);
`

export class AppDb {
  private readonly db: DatabaseSync

  constructor(file: string) {
    mkdirSync(dirname(file), { recursive: true })
    this.db = new DatabaseSync(file)
    this.db.exec(SCHEMA)
    this.ensureDefaultContext()
    this.migrate()
    this.seedBuiltinTemplates()
  }

  private migrate(): void {
    const cols = this.db.prepare(`PRAGMA table_info(history)`).all() as unknown as { name: string }[]
    if (!cols.some((c) => c.name === 'context_id')) {
      this.db.exec(`ALTER TABLE history ADD COLUMN context_id TEXT`)
    }
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_history_context ON history(context_id)`)
    // v0.3.1：旧版本历史没有 context_id，归到第一个（默认）项目，避免按项目过滤后旧记录“消失”
    const first = this.db.prepare(`SELECT id FROM contexts ORDER BY created_at ASC LIMIT 1`).get() as unknown as { id: string } | undefined
    if (first) this.db.prepare(`UPDATE history SET context_id = ? WHERE context_id IS NULL`).run(first.id)
  }

  close(): void {
    try {
      this.db.close()
    } catch {
      /* 已关闭 */
    }
  }

  // ---------- history ----------

  createHistory(e: {
    kind: HistoryRow['kind']
    mode: string
    input: string
    feedback?: string | null
    parentId?: string | null
    provider: string
    contextId?: string | null
  }): HistoryRow {
    const now = Date.now()
    const row: HistoryRow = {
      id: randomUUID(),
      parentId: e.parentId ?? null,
      contextId: e.contextId !== undefined ? e.contextId : this.getActiveContextId(),
      kind: e.kind,
      mode: e.mode,
      input: e.input,
      feedback: e.feedback ?? null,
      output: '',
      status: 'running',
      error: null,
      provider: e.provider,
      model: null,
      durationMs: null,
      createdAt: now,
      updatedAt: now
    }
    this.db
      .prepare(
        `INSERT INTO history (id, parent_id, context_id, kind, mode, input, feedback, output, status, error, provider, model, duration_ms, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        row.id,
        row.parentId,
        row.contextId,
        row.kind,
        row.mode,
        row.input,
        row.feedback,
        row.output,
        row.status,
        row.error,
        row.provider,
        row.model,
        row.durationMs,
        row.createdAt,
        row.updatedAt
      )
    return row
  }

  updateProgress(id: string, output: string): void {
    this.db.prepare(`UPDATE history SET output = ?, updated_at = ? WHERE id = ?`).run(output, Date.now(), id)
  }

  setHistoryModel(id: string, model: string | null): void {
    this.db.prepare(`UPDATE history SET model = ?, updated_at = ? WHERE id = ?`).run(model, Date.now(), id)
  }

  finishHistory(
    id: string,
    p: { output: string; status: HistoryStatus; error?: string | null; durationMs: number; model?: string | null }
  ): HistoryRow | null {
    this.db
      .prepare(
        `UPDATE history SET output = ?, status = ?, error = ?, duration_ms = ?, model = ?, updated_at = ? WHERE id = ?`
      )
      .run(p.output, p.status, p.error ?? null, p.durationMs, p.model ?? null, Date.now(), id)
    return this.getHistory(id)
  }

  listHistory(limit = 60, offset = 0, contextId?: string | null): HistoryRow[] {
    if (contextId !== undefined) {
      const rows = this.db
        .prepare(`SELECT * FROM history WHERE context_id IS ? ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(contextId, limit, offset) as unknown as RawHistory[]
      return rows.map(toHistory)
    }
    const rows = this.db
      .prepare(`SELECT * FROM history ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(limit, offset) as unknown as RawHistory[]
    return rows.map(toHistory)
  }

  getHistory(id: string): HistoryRow | null {
    const r = this.db.prepare(`SELECT * FROM history WHERE id = ?`).get(id) as unknown as RawHistory | undefined
    return r ? toHistory(r) : null
  }

  deleteHistory(id: string): boolean {
    const res = this.db.prepare(`DELETE FROM history WHERE id = ?`).run(id)
    return Number(res.changes) > 0
  }

  /** 清理上次异常退出遗留的 running 记录 */
  markStaleRunningAsError(): number {
    const res = this.db
      .prepare(`UPDATE history SET status = 'error', error = ?, updated_at = ? WHERE status = 'running'`)
      .run('上一次运行中断（应用退出或崩溃）', Date.now())
    return Number(res.changes)
  }

  // ---------- settings ----------

  getSetting<T>(key: string, fallback: T): T {
    const r = this.db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as unknown as
      | { value: string }
      | undefined
    if (!r) return fallback
    try {
      return JSON.parse(r.value) as T
    } catch {
      return fallback
    }
  }

  setSetting(key: string, value: unknown): void {
    this.db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, JSON.stringify(value), Date.now())
  }

  deleteSetting(key: string): void {
    this.db.prepare(`DELETE FROM settings WHERE key = ?`).run(key)
  }

  allSettings(): Record<string, unknown> {
    const rows = this.db.prepare(`SELECT key, value FROM settings`).all() as unknown as {
      key: string
      value: string
    }[]
    const out: Record<string, unknown> = {}
    for (const r of rows) {
      try {
        out[r.key] = JSON.parse(r.value)
      } catch {
        /* 忽略坏值 */
      }
    }
    return out
  }

  /** 可安全展示 / 导出的设置：剔除 API Key 加密配置（providers.config） */
  publicSettings(): Record<string, unknown> {
    const all = this.allSettings()
    delete all['providers.config']
    return all
  }

  // ---------- favorites ----------

  private touchCategory(category: string | null | undefined): void {
    if (category === undefined) return
    if (category === null || category === '') return
    this.db
      .prepare(`INSERT OR IGNORE INTO favorite_categories (name, created_at) VALUES (?, ?)`)
      .run(category, Date.now())
  }

  private touchTags(tags: string[]): void {
    const now = Date.now()
    for (const t of tags) {
      const name = t.trim()
      if (!name) continue
      this.db.prepare(`INSERT OR IGNORE INTO favorite_tags (name, created_at) VALUES (?, ?)`).run(name, now)
    }
  }

  addFavorite(e: {
    title: string
    content: string
    mode?: string
    category?: string | null
    tags?: string[]
    source?: string
  }): FavoriteRow {
    const now = Date.now()
    const row: FavoriteRow = {
      id: randomUUID(),
      title: e.title.trim(),
      content: e.content,
      mode: e.mode ?? 'basic-user',
      category: e.category ? e.category.trim() : null,
      tags: (e.tags ?? []).map((t) => t.trim()).filter(Boolean),
      source: e.source ?? 'ui',
      version: 1,
      createdAt: now,
      updatedAt: now
    }
    this.db
      .prepare(
        `INSERT INTO favorites (id, title, content, mode, category, tags, source, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        row.id,
        row.title,
        row.content,
        row.mode,
        row.category,
        JSON.stringify(row.tags),
        row.source,
        row.version,
        row.createdAt,
        row.updatedAt
      )
    this.touchCategory(row.category)
    this.touchTags(row.tags)
    return row
  }

  getFavorite(id: string): FavoriteRow | null {
    const r = this.db.prepare(`SELECT * FROM favorites WHERE id = ?`).get(id) as unknown as RawFavorite | undefined
    return r ? toFavorite(r) : null
  }

  listFavorites(limit = 50, offset = 0, category?: string | null): FavoriteRow[] {
    if (category) {
      const rows = this.db
        .prepare(`SELECT * FROM favorites WHERE category = ? ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
        .all(category, limit, offset) as unknown as RawFavorite[]
      return rows.map(toFavorite)
    }
    const rows = this.db
      .prepare(`SELECT * FROM favorites ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
      .all(limit, offset) as unknown as RawFavorite[]
    return rows.map(toFavorite)
  }

  /** 关键词搜索（标题 / 内容 / 分类 / 标签），多个词用空格分隔（AND 关系） */
  searchFavorites(query: string, limit = 30, category?: string | null): FavoriteRow[] {
    const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, 8)
    const where: string[] = []
    const params: (string | number)[] = []
    if (category) {
      where.push(`category = ?`)
      params.push(category)
    }
    for (const t of terms) {
      where.push(
        `(title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\' OR IFNULL(category,'') LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\')`
      )
      const like = `%${t.replace(/[\\%_]/g, (m) => '\\' + m)}%`
      params.push(like, like, like, like)
    }
    const sql = `SELECT * FROM favorites ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY updated_at DESC LIMIT ?`
    params.push(limit)
    const rows = this.db.prepare(sql).all(...params) as unknown as RawFavorite[]
    return rows.map(toFavorite)
  }

  updateFavorite(
    id: string,
    patch: { title?: string; content?: string; mode?: string; category?: string | null; tags?: string[] }
  ): FavoriteRow | null {
    const before = this.getFavorite(id)
    if (!before) return null
    const next: FavoriteRow = {
      ...before,
      title: patch.title !== undefined ? patch.title.trim() : before.title,
      content: patch.content !== undefined ? patch.content : before.content,
      mode: patch.mode !== undefined ? patch.mode : before.mode,
      category: patch.category !== undefined ? (patch.category ? patch.category.trim() : null) : before.category,
      tags: patch.tags !== undefined ? patch.tags.map((t) => t.trim()).filter(Boolean) : before.tags,
      version: before.version + 1,
      updatedAt: Date.now()
    }
    this.db
      .prepare(
        `UPDATE favorites SET title = ?, content = ?, mode = ?, category = ?, tags = ?, version = ?, updated_at = ? WHERE id = ?`
      )
      .run(next.title, next.content, next.mode, next.category, JSON.stringify(next.tags), next.version, next.updatedAt, id)
    this.touchCategory(next.category)
    this.touchTags(next.tags)
    return next
  }

  deleteFavorite(id: string): boolean {
    const res = this.db.prepare(`DELETE FROM favorites WHERE id = ?`).run(id)
    return Number(res.changes) > 0
  }

  listFavoriteCategories(): { name: string; count: number }[] {
    const rows = this.db
      .prepare(
        `SELECT c.name AS name, (SELECT COUNT(*) FROM favorites f WHERE f.category = c.name) AS count
         FROM favorite_categories c WHERE count > 0 ORDER BY count DESC, c.name ASC`
      )
      .all() as unknown as { name: string; count: number }[]
    return rows
  }

  // ---------- templates ----------

  seedBuiltinTemplates(): void {
    const now = Date.now()
    const stmt = this.db.prepare(
      `INSERT INTO templates (id, name, category, description, mode, content, variables, builtin, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, description = excluded.description,
         mode = excluded.mode, content = excluded.content, variables = excluded.variables, updated_at = excluded.updated_at
       WHERE templates.builtin = 1`
    )
    for (const t of BUILTIN_TEMPLATES) {
      stmt.run(t.id, t.name, t.category, t.description, t.mode, t.content, JSON.stringify(extractVariables(t.content)), now, now)
    }
  }

  listTemplates(): TemplateRow[] {
    const rows = this.db
      .prepare(`SELECT * FROM templates ORDER BY builtin DESC, category ASC, name ASC`)
      .all() as unknown as RawTemplate[]
    return rows.map(toTemplate)
  }

  /** 按 id 取；找不到时按名称精确匹配（不区分大小写） */
  getTemplate(idOrName: string): TemplateRow | null {
    const byId = this.db.prepare(`SELECT * FROM templates WHERE id = ?`).get(idOrName) as unknown as
      | RawTemplate
      | undefined
    if (byId) return toTemplate(byId)
    const byName = this.db
      .prepare(`SELECT * FROM templates WHERE lower(name) = lower(?)`)
      .get(idOrName) as unknown as RawTemplate | undefined
    return byName ? toTemplate(byName) : null
  }

  saveTemplate(e: {
    id?: string | null
    name: string
    category?: string | null
    description?: string | null
    mode?: string | null
    content: string
  }): TemplateRow {
    const now = Date.now()
    const id = e.id && e.id.trim() ? e.id.trim() : `user:${randomUUID()}`
    const existing = this.db.prepare(`SELECT * FROM templates WHERE id = ?`).get(id) as unknown as
      | RawTemplate
      | undefined
    if (existing && existing.builtin) {
      throw new Error(`内置模板不可修改（id=${id}），请用新 id 另存为自定义模板`)
    }
    const row: TemplateRow = {
      id,
      name: e.name.trim(),
      category: (e.category ?? '').trim() || '自定义',
      description: (e.description ?? '').trim(),
      mode: e.mode === 'basic-system' ? 'basic-system' : 'basic-user',
      content: e.content,
      variables: extractVariables(e.content),
      builtin: false,
      createdAt: existing ? existing.created_at : now,
      updatedAt: now
    }
    this.db
      .prepare(
        `INSERT INTO templates (id, name, category, description, mode, content, variables, builtin, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, description = excluded.description,
           mode = excluded.mode, content = excluded.content, variables = excluded.variables, updated_at = excluded.updated_at`
      )
      .run(row.id, row.name, row.category, row.description, row.mode, row.content, JSON.stringify(row.variables), row.createdAt, row.updatedAt)
    return row
  }

  deleteTemplate(id: string): { ok: boolean; reason?: string } {
    const existing = this.db.prepare(`SELECT * FROM templates WHERE id = ?`).get(id) as unknown as
      | RawTemplate
      | undefined
    if (!existing) return { ok: false, reason: 'not-found' }
    if (existing.builtin) return { ok: false, reason: 'builtin' }
    this.db.prepare(`DELETE FROM templates WHERE id = ?`).run(id)
    return { ok: true }
  }

  // ---------- contexts ----------

  private ensureDefaultContext(): void {
    const row = this.db.prepare(`SELECT COUNT(*) AS c FROM contexts`).get() as unknown as { c: number }
    if (Number(row.c) === 0) {
      this.createContext('默认项目', '默认上下文：所有历史与收藏默认归到这里')
    }
  }

  listContexts(): ContextRow[] {
    const rows = this.db.prepare(`SELECT * FROM contexts ORDER BY created_at ASC`).all() as unknown as RawContext[]
    return rows.map(toContext)
  }

  getContext(id: string): ContextRow | null {
    const r = this.db.prepare(`SELECT * FROM contexts WHERE id = ?`).get(id) as unknown as RawContext | undefined
    return r ? toContext(r) : null
  }

  getContextByName(name: string): ContextRow | null {
    const r = this.db.prepare(`SELECT * FROM contexts WHERE name = ?`).get(name) as unknown as RawContext | undefined
    return r ? toContext(r) : null
  }

  createContext(name: string, description = ''): ContextRow {
    const clean = name.trim()
    if (!clean) throw new Error('上下文名称不能为空')
    if (this.getContextByName(clean)) throw new Error(`上下文已存在：${clean}`)
    const now = Date.now()
    const row: ContextRow = { id: randomUUID(), name: clean, description: description.trim(), createdAt: now, updatedAt: now }
    this.db
      .prepare(`INSERT INTO contexts (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`)
      .run(row.id, row.name, row.description, row.createdAt, row.updatedAt)
    return row
  }

  /** 当前激活的上下文 id（存 settings['context.activeId']；缺失或失效时回退到第一个上下文） */
  getActiveContextId(): string | null {
    const id = this.getSetting<string | null>('context.activeId', null)
    if (id) {
      const ctx = this.getContext(id)
      if (ctx) return ctx.id
    }
    const first = this.listContexts()[0]
    return first ? first.id : null
  }

  setActiveContext(id: string | null): void {
    if (id === null) {
      this.deleteSetting('context.activeId')
      return
    }
    const ctx = this.getContext(id)
    if (!ctx) throw new Error(`上下文不存在：${id}`)
    this.setSetting('context.activeId', ctx.id)
  }

  // ---------- mcp audit ----------

  addAudit(e: {
    tool: string
    argsSummary?: string | null
    resultSummary?: string | null
    ok: boolean
    error?: string | null
    durationMs?: number | null
    snapshot?: WriteSnapshot | null
  }): AuditRow {
    const id = randomUUID()
    const ts = Date.now()
    this.db
      .prepare(
        `INSERT INTO mcp_audit (id, ts, tool, args_summary, result_summary, ok, error, duration_ms, snapshot, rolled_back)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        id,
        ts,
        e.tool,
        e.argsSummary ?? null,
        e.resultSummary ?? null,
        e.ok ? 1 : 0,
        e.error ?? null,
        e.durationMs ?? null,
        e.snapshot ? JSON.stringify(e.snapshot) : null
      )
    return {
      id,
      ts,
      tool: e.tool,
      argsSummary: e.argsSummary ?? null,
      resultSummary: e.resultSummary ?? null,
      ok: e.ok,
      error: e.error ?? null,
      durationMs: e.durationMs ?? null,
      rolledBack: false,
      hasSnapshot: !!e.snapshot
    }
  }

  listAudit(limit = 50, offset = 0): AuditRow[] {
    const rows = this.db
      .prepare(`SELECT * FROM mcp_audit ORDER BY ts DESC LIMIT ? OFFSET ?`)
      .all(limit, offset) as unknown as RawAudit[]
    return rows.map(toAudit)
  }

  getAuditFull(id: string): AuditFullRow | null {
    const r = this.db.prepare(`SELECT * FROM mcp_audit WHERE id = ?`).get(id) as unknown as RawAudit | undefined
    if (!r) return null
    return { ...toAudit(r), snapshot: r.snapshot }
  }

  markAuditRolledBack(id: string): void {
    this.db.prepare(`UPDATE mcp_audit SET rolled_back = 1 WHERE id = ?`).run(id)
  }

  clearAudit(): void {
    this.db.exec(`DELETE FROM mcp_audit`)
  }

  /** 按快照回滚一次写操作。返回是否成功（失败时抛出原因）。 */
  applySnapshot(snap: WriteSnapshot): void {
    const now = Date.now()
    if (snap.table === 'favorites') {
      const before = snap.before as unknown as FavoriteRow | null
      if (snap.op === 'create') {
        this.deleteFavorite(snap.id)
      } else if (snap.op === 'update' && before) {
        const tags = Array.isArray(before.tags) ? before.tags : []
        this.db
          .prepare(
            `INSERT INTO favorites (id, title, content, mode, category, tags, source, version, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET title = excluded.title, content = excluded.content, mode = excluded.mode,
               category = excluded.category, tags = excluded.tags, source = excluded.source, version = excluded.version, updated_at = excluded.updated_at`
          )
          .run(
            snap.id,
            String(before.title ?? ''),
            String(before.content ?? ''),
            String(before.mode ?? 'basic-user'),
            (before.category as string | null) ?? null,
            JSON.stringify(tags),
            String(before.source ?? 'ui'),
            Number(before.version ?? 1),
            Number(before.createdAt ?? now),
            now
          )
      } else if (snap.op === 'delete' && before) {
        const tags = Array.isArray(before.tags) ? before.tags : []
        this.db
          .prepare(
            `INSERT OR IGNORE INTO favorites (id, title, content, mode, category, tags, source, version, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            snap.id,
            String(before.title ?? ''),
            String(before.content ?? ''),
            String(before.mode ?? 'basic-user'),
            (before.category as string | null) ?? null,
            JSON.stringify(tags),
            String(before.source ?? 'ui'),
            Number(before.version ?? 1),
            Number(before.createdAt ?? now),
            now
          )
      }
      return
    }
    if (snap.table === 'templates') {
      const before = snap.before as unknown as TemplateRow | null
      if (snap.op === 'create') {
        this.db.prepare(`DELETE FROM templates WHERE id = ? AND builtin = 0`).run(snap.id)
      } else if (snap.op === 'update' && before) {
        this.db
          .prepare(
            `INSERT INTO templates (id, name, category, description, mode, content, variables, builtin, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, description = excluded.description,
               mode = excluded.mode, content = excluded.content, variables = excluded.variables, updated_at = excluded.updated_at`
          )
          .run(
            snap.id,
            String(before.name ?? ''),
            String(before.category ?? '自定义'),
            String(before.description ?? ''),
            String(before.mode ?? 'basic-user'),
            String(before.content ?? ''),
            JSON.stringify(Array.isArray(before.variables) ? before.variables : []),
            Number(before.createdAt ?? now),
            now
          )
      } else if (snap.op === 'delete' && before) {
        this.db
          .prepare(
            `INSERT OR IGNORE INTO templates (id, name, category, description, mode, content, variables, builtin, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
          )
          .run(
            snap.id,
            String(before.name ?? ''),
            String(before.category ?? '自定义'),
            String(before.description ?? ''),
            String(before.mode ?? 'basic-user'),
            String(before.content ?? ''),
            JSON.stringify(Array.isArray(before.variables) ? before.variables : []),
            Number(before.createdAt ?? now),
            now
          )
      }
      return
    }
    if (snap.table === 'contexts') {
      const before = snap.before as unknown as ContextRow | null
      if (snap.op === 'create') {
        this.db.prepare(`DELETE FROM contexts WHERE id = ?`).run(snap.id)
        if (this.getSetting<string | null>('context.activeId', null) === snap.id) this.deleteSetting('context.activeId')
      } else if (snap.op === 'delete' && before) {
        this.db
          .prepare(`INSERT OR IGNORE INTO contexts (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`)
          .run(snap.id, String(before.name ?? ''), String(before.description ?? ''), Number(before.createdAt ?? now), now)
      }
      return
    }
    if (snap.table === 'settings') {
      if (snap.op === 'create' || snap.op === 'update') {
        if (snap.before && 'value' in snap.before) this.setSetting(snap.id, snap.before.value)
        else this.deleteSetting(snap.id)
      }
    }
  }
}