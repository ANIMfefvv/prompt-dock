import { randomUUID } from 'node:crypto'
import type { ChatMessage, LlmProvider, OptimizeMode } from '@promptdock/core'
import {
  buildCompareMessages,
  buildEvaluateMessages,
  buildExtractVariablesMessages,
  buildImagePromptMessages,
  buildIterateMessages,
  buildOptimizeMessages,
  buildRewriteFromEvaluationMessages,
  buildVideoPromptMessages
} from '@promptdock/core'
import type { AppDb, HistoryKind, HistoryRow } from './db'
import { isAbortError } from './doubao/driver'
import type { ResolvedModel } from './providers/router'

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

/** 工作台支持的任务类型（8 个功能入口一一对应） */
export type TaskKind = HistoryKind

export interface TaskRequest {
  kind: TaskKind
  /** 主文本：优化原文 / 评测对象 / 对比的 A 版 / 待改写原文 */
  text: string
  /** iterate: 修改意见；compare: B 版；rewrite: 评测意见 */
  feedback?: string
  mode: OptimizeMode
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
  /** 统一模型 id；不传 = 模型中心当前选中的模型 */
  model?: string
}

export interface OptimizeRequest {
  text: string
  mode: OptimizeMode
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
  model?: string
}

export interface IterateRequest {
  parentId?: string | null
  previous: string
  feedback: string
  mode: OptimizeMode
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
  model?: string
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

interface StartPayload {
  kind: TaskKind
  mode: OptimizeMode
  input: string
  feedback: string | null
  parentId: string | null
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
  model?: string
}

function buildMessagesFor(kind: TaskKind, input: string, feedback: string | null, mode: OptimizeMode): ChatMessage[] {
  const fb = feedback ?? ''
  switch (kind) {
    case 'iterate':
      return buildIterateMessages({ previous: input, feedback: fb, mode })
    case 'evaluate':
      return buildEvaluateMessages({ prompt: input, mode })
    case 'rewrite':
      return buildRewriteFromEvaluationMessages({ prompt: input, evaluation: fb, mode })
    case 'compare':
      return buildCompareMessages({ a: input, b: fb, mode })
    case 'extract-variables':
      return buildExtractVariablesMessages({ prompt: input })
    case 'image-prompt':
      return buildImagePromptMessages({ text: input })
    case 'video-prompt':
      return buildVideoPromptMessages({ text: input })
    case 'optimize':
    default:
      return buildOptimizeMessages({ text: input, mode })
  }
}

/** 优化 / 迭代 / 评测 / 对比 / 提取变量 / 图像与视频提示词：调模型路由流式生成 → 落历史 → 事件推给渲染层 */
export class OptimizeService {
  private readonly jobs = new Map<string, ActiveJob>()

  constructor(
    private readonly db: AppDb,
    private readonly provider: LlmProvider,
    private readonly emit: (ev: JobEvent) => void,
    private readonly resolveModel: (modelId?: string) => ResolvedModel
  ) {}

  listActiveJobs(): string[] {
    return [...this.jobs.keys()]
  }

  /** 面向 UI 的通用发起接口（不等待结果） */
  startTask(req: TaskRequest): { jobId: string; historyId: string } {
    return this.start({
      kind: req.kind,
      mode: req.mode,
      input: req.text.trim(),
      feedback: req.feedback !== undefined ? req.feedback.trim() : null,
      parentId: null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat,
      model: req.model
    })
  }

  /** 面向 MCP 工具：发起并等待结束 */
  runTaskAwait(req: TaskRequest): StartedJob {
    return this.start({
      kind: req.kind,
      mode: req.mode,
      input: req.text.trim(),
      feedback: req.feedback !== undefined ? req.feedback.trim() : null,
      parentId: null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat,
      model: req.model
    })
  }

  /** 面向 UI 的发起接口（不等待结果） */
  startOptimize(req: OptimizeRequest): { jobId: string; historyId: string } {
    return this.start({
      kind: 'optimize',
      mode: req.mode,
      input: req.text.trim(),
      feedback: null,
      parentId: null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat,
      model: req.model
    })
  }

  startIterate(req: IterateRequest): { jobId: string; historyId: string } {
    return this.start({
      kind: 'iterate',
      mode: req.mode,
      input: req.previous,
      feedback: req.feedback.trim(),
      parentId: req.parentId ?? null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat,
      model: req.model
    })
  }

  /** 面向 MCP 工具：发起并等待结束，返回最终结果 */
  runOptimizeAwait(req: OptimizeRequest): StartedJob {
    return this.start({
      kind: 'optimize',
      mode: req.mode,
      input: req.text.trim(),
      feedback: null,
      parentId: null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat,
      model: req.model
    })
  }

  runIterateAwait(req: IterateRequest): StartedJob {
    return this.start({
      kind: 'iterate',
      mode: req.mode,
      input: req.previous,
      feedback: req.feedback.trim(),
      parentId: req.parentId ?? null,
      deepThink: req.deepThink,
      webSearch: req.webSearch,
      newChat: req.newChat,
      model: req.model
    })
  }

  private start(a: StartPayload): StartedJob {
    // 先解析模型：模型不可用（如 API 服务商未配置）直接抛错给调用方，不产生失败历史
    const resolved = this.resolveModel(a.model)
    const modelLabel = resolved.doubao ? resolved.name : `${resolved.providerName} · ${resolved.name}`
    const jobId = randomUUID()
    const row = this.db.createHistory({
      kind: a.kind,
      mode: a.mode,
      input: a.input,
      feedback: a.feedback,
      parentId: a.parentId,
      provider: resolved.providerId
    })
    this.db.setHistoryModel(row.id, modelLabel)
    row.model = modelLabel
    const controller = new AbortController()
    let resolveDone: (o: JobOutcome) => void = () => {}
    const done = new Promise<JobOutcome>((resolve) => {
      resolveDone = resolve
    })
    this.jobs.set(jobId, { controller, historyId: row.id, resolve: resolveDone })
    this.emit({ jobId, type: 'created', history: row })
    void this.run(jobId, row, a, resolved, modelLabel, controller)
    return { jobId, historyId: row.id, done }
  }

  private async run(
    jobId: string,
    row: HistoryRow,
    a: StartPayload,
    resolved: ResolvedModel,
    modelLabel: string,
    controller: AbortController
  ): Promise<void> {
    const startedAt = Date.now()
    const messages = buildMessagesFor(a.kind, a.input, a.feedback, a.mode)

    let acc = ''
    let lastPersist = 0
    try {
      for await (const chunk of this.provider.chat(
        messages,
        {
          deepThink: a.deepThink,
          webSearch: a.webSearch,
          newChat: a.newChat ?? true,
          model: resolved.id,
          modelName: resolved.name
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
            model: modelLabel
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
        model: modelLabel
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
        durationMs: Date.now() - startedAt,
        model: modelLabel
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