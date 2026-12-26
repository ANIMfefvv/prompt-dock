import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'

export type HistoryStatus = 'running' | 'done' | 'error' | 'cancelled'

export interface HistoryRow {
  id: string
  parentId: string | null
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

interface RawRow {
  id: string
  parent_id: string | null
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

function toRow(r: RawRow): HistoryRow {
  return {
    id: r.id,
    parentId: r.parent_id,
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

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY,
  parent_id TEXT,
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
`

export class AppDb {
  private readonly db: DatabaseSync

  constructor(file: string) {
    mkdirSync(dirname(file), { recursive: true })
    this.db = new DatabaseSync(file)
    this.db.exec(SCHEMA)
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
  }): HistoryRow {
    const now = Date.now()
    const row: HistoryRow = {
      id: randomUUID(),
      parentId: e.parentId ?? null,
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
        `INSERT INTO history (id, parent_id, kind, mode, input, feedback, output, status, error, provider, model, duration_ms, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        row.id,
        row.parentId,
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

  listHistory(limit = 60, offset = 0): HistoryRow[] {
    const rows = this.db
      .prepare(`SELECT * FROM history ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(limit, offset) as unknown as RawRow[]
    return rows.map(toRow)
  }

  getHistory(id: string): HistoryRow | null {
    const r = this.db.prepare(`SELECT * FROM history WHERE id = ?`).get(id) as unknown as RawRow | undefined
    return r ? toRow(r) : null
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
}