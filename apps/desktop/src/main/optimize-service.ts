import { randomUUID } from 'node:crypto'
import type { LlmProvider, OptimizeMode } from '@promptdock/core'
import { buildIterateMessages, buildOptimizeMessages } from '@promptdock/core'
import type { AppDb, HistoryRow } from './db'
import { isAbortError } from './doubao/driver'

export type JobEventType = 'created' | 'status' | 'delta' | 'done' | 'error' | 'cancelled'

export interface JobEvent {
  jobId: string
  type: JobEventType
  /** created: 完整的历史行；done/cancelled/error: 更新后的历史行 */
  history?: HistoryRow
  status?: string
  delta?: string
  text?: string
  message?: string
}

export interface JobOutcome {
  status: 'done' | 'error' | 'cancelled'
  text: string
  error?: string
  history?: HistoryRow
}

export interface OptimizeRequest {
  text: string
  mode: OptimizeMode
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
}

export interface IterateRequest {
  parentId?: string | null
  previous: string
  feedback: string
  mode: OptimizeMode
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
}

export interface StartedJob {
  jobId: string
  historyId: string
  /** 任务结束（done / error / cancelled）时 resolve；不会 reject */
  done: Promise<JobOutcome>
}

interface ActiveJob {
  controller: AbortController
  historyId: string
  resolve: (o: JobOutcome) => void
}

/** 优化 / 迭代任务：调 provider 流式生成 → 落历史 → 事件推给渲染层 */
export class OptimizeService {
  private readonly jobs = new Map<string, ActiveJob>()

  constructor(
    private readonly db: AppDb,
    private readonly provider: LlmProvider,
    private readonly emit: (ev: JobEvent) => void
  ) {}

  listActiveJobs(): string[] {
    return [...this.jobs.keys()]
  }

  /** 面向 UI 的发起接口（不等待结果） */
  startOptimize(req: OptimizeRequest): { jobId: string; historyId: string } {
    const { jobId, historyId } = this.start('optimize', {
      mode: req.mode,
      input: req.text.trim(),
      feedback: null,
      parentId: null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat
    })
    return { jobId, historyId }
  }

  startIterate(req: IterateRequest): { jobId: string; historyId: string } {
    const { jobId, historyId } = this.start('iterate', {
      mode: req.mode,
      input: req.previous,
      feedback: req.feedback.trim(),
      parentId: req.parentId ?? null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat
    })
    return { jobId, historyId }
  }

  /** 面向 MCP 工具：发起并等待结束，返回最终结果 */
  runOptimizeAwait(req: OptimizeRequest): StartedJob {
    return this.start('optimize', {
      mode: req.mode,
      input: req.text.trim(),
      feedback: null,
      parentId: null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat
    })
  }

  runIterateAwait(req: IterateRequest): StartedJob {
    return this.start('iterate', {
      mode: req.mode,
      input: req.previous,
      feedback: req.feedback.trim(),
      parentId: req.parentId ?? null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat
    })
  }

  private start(
    kind: 'optimize' | 'iterate',
    a: {
      mode: OptimizeMode
      input: string
      feedback: string | null
      parentId: string | null
      deepThink?: boolean
      webSearch?: boolean
      newChat?: boolean
    }
  ): StartedJob {
    const jobId = randomUUID()
    const row = this.db.createHistory({
      kind,
      mode: a.mode,
      input: a.input,
      feedback: a.feedback,
      parentId: a.parentId,
      provider: this.provider.id
    })
    const controller = new AbortController()
    let resolveDone: (o: JobOutcome) => void = () => {}
    const done = new Promise<JobOutcome>((resolve) => {
      resolveDone = resolve
    })
    this.jobs.set(jobId, { controller, historyId: row.id, resolve: resolveDone })
    this.emit({ jobId, type: 'created', history: row })
    void this.run(jobId, row, a, controller)
    return { jobId, historyId: row.id, done }
  }

  private async run(
    jobId: string,
    row: HistoryRow,
    a: {
      mode: OptimizeMode
      input: string
      feedback: string | null
      deepThink?: boolean
      webSearch?: boolean
      newChat?: boolean
    },
    controller: AbortController
  ): Promise<void> {
    const startedAt = Date.now()
    const messages =
      row.kind === 'iterate'
        ? buildIterateMessages({ previous: a.input, feedback: a.feedback ?? '', mode: a.mode })
        : buildOptimizeMessages({ text: a.input, mode: a.mode })

    let acc = ''
    let lastPersist = 0
    try {
      for await (const chunk of this.provider.chat(
        messages,
        {
          deepThink: a.deepThink,
          webSearch: a.webSearch,
          newChat: a.newChat ?? true
        },
        controller.signal
      )) {
        if (chunk.type === 'status') {
          this.emit({ jobId, type: 'status', status: chunk.status })
        } else if (chunk.type === 'delta') {
          acc += chunk.text
          this.emit({ jobId, type: 'delta', delta: chunk.text })
          const now = Date.now()
          if (now - lastPersist > 1500) {
            lastPersist = now
            this.db.updateProgress(row.id, acc)
          }
        } else if (chunk.type === 'done') {
          const finalText = (chunk.text ?? '').trim() || acc.trim()
          acc = finalText
          const updated = this.db.finishHistory(row.id, {
            output: finalText,
            status: 'done',
            durationMs: Date.now() - startedAt,
            model: 'doubao-web'
          })
          this.finishCleanup(jobId, 'done', finalText, undefined, updated)
          this.emit({ jobId, type: 'done', text: finalText, history: updated ?? undefined })
          return
        } else if (chunk.type === 'error') {
          throw new Error(chunk.message)
        }
      }
      // 流意外结束（没有 done 分片）但已有文本：按完成处理
      const updated = this.db.finishHistory(row.id, {
        output: acc.trim(),
        status: 'done',
        durationMs: Date.now() - startedAt,
        model: 'doubao-web'
      })
      this.finishCleanup(jobId, 'done', acc.trim(), undefined, updated)
      this.emit({ jobId, type: 'done', text: acc.trim(), history: updated ?? undefined })
    } catch (e: unknown) {
      const aborted = controller.signal.aborted || isAbortError(e)
      const message = e instanceof Error ? e.message : String(e)
      const updated = this.db.finishHistory(row.id, {
        output: acc,
        status: aborted ? 'cancelled' : 'error',
        error: aborted ? null : message,
        durationMs: Date.now() - startedAt
      })
      this.finishCleanup(jobId, aborted ? 'cancelled' : 'error', acc, aborted ? undefined : message, updated)
      this.emit({
        jobId,
        type: aborted ? 'cancelled' : 'error',
        message: aborted ? '已取消' : message,
        history: updated ?? undefined
      })
    }
  }

  private finishCleanup(
    jobId: string,
    status: JobOutcome['status'],
    text: string,
    error?: string,
    history?: HistoryRow | null
  ): void {
    const job = this.jobs.get(jobId)
    this.jobs.delete(jobId)
    job?.resolve({ status, text, error, history: history ?? undefined })
  }

  cancel(jobId: string): boolean {
    const job = this.jobs.get(jobId)
    if (!job) return false
    job.controller.abort()
    return true
  }
}