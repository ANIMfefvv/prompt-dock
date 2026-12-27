import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import type {
  ChatMessage,
  ChatOptions,
  LlmProvider,
  OptimizeMode,
  PromptTemplate
} from '@promptdock/core'
import {
  BUILTIN_TEMPLATES,
  buildCompareMessages,
  buildEvaluateMessages,
  buildExtractVariablesMessages,
  buildGenerateVariableValuesMessages,
  buildImagePromptMessages,
  buildProOptimizeMessages,
  buildRewriteFromEvaluationMessages,
  buildVideoPromptMessages,
  extractVariables,
  fillTemplate
} from '@promptdock/core'
import type { AppDb, FavoriteRow, TemplateRow, WriteSnapshot } from '../db'
import type { OptimizeService } from '../optimize-service'

export interface DoubaoStatusLite {
  viewCreated: boolean
  loaded: boolean
  loggedIn: boolean
  loginBy: string
  url: string
}

export interface ToolRuntime {
  db: AppDb
  optimize: OptimizeService
  provider: LlmProvider
  appInfo: { name: string; version: string; dataDir: string }
  doubaoStatus: () => Promise<DoubaoStatusLite>
  mcpInfo: () => { running: boolean; port: number; url: string; since: number | null }
  snapshot: WriteSnapshot | null
}

export const TOOL_COUNT_EXPECTED = 30

// ---------- helpers ----------

function textResult(payload: unknown, isError = false): CallToolResult {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2)
  return isError ? { content: [{ type: 'text', text }], isError: true } : { content: [{ type: 'text', text }] }
}

function errorResult(message: string): CallToolResult {
  return textResult({ error: message }, true)
}

/** 从模型输出里尽量抠出 JSON（允许包裹 ```json 代码块或前后有少量说明文字） */
export function coerceJson(raw: string): unknown | null {
  const s = String(raw ?? '').trim()
  if (!s) return null
  const tryParse = (cand: string): unknown | null => {
    try {
      return JSON.parse(cand)
    } catch {
      return null
    }
  }
  const direct = tryParse(s)
  if (direct !== null) return direct
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence && fence[1]) {
    const v = tryParse(fence[1].trim())
    if (v !== null) return v
  }
  const firstObj = s.indexOf('{')
  const firstArr = s.indexOf('[')
  const starts = [firstObj, firstArr].filter((i) => i >= 0)
  if (starts.length === 0) return null
  const start = Math.min(...starts)
  const open = s[start] === '{' ? '{' : '['
  const close = open === '{' ? '}' : ']'
  const end = s.lastIndexOf(close)
  if (end > start) return tryParse(s.slice(start, end + 1))
  return null
}

function llmResult(raw: string): CallToolResult {
  const parsed = coerceJson(raw)
  if (parsed !== null) return textResult({ result: parsed, raw })
  return textResult({ result: raw })
}

function summarize(v: unknown, max = 320): string {
  let s: string
  try {
    s = typeof v === 'string' ? v : JSON.stringify(v)
  } catch {
    s = String(v)
  }
  s = s.replace(/\s+/g, ' ').trim()
  return s.length > max ? s.slice(0, max) + '…' : s
}

function asMode(v: unknown, fallback: OptimizeMode = 'basic-user'): OptimizeMode {
  return v === 'basic-system' ? 'basic-system' : v === 'basic-user' ? 'basic-user' : fallback
}

const sleepOpts = { deepThink: false, webSearch: false, newChat: true } as const

// ---------- registration ----------

export function registerTools(server: McpServer, rt: ToolRuntime): number {
  const db = rt.db

  /** 统一包装：审计日志 + 错误转成 isError 结果 + 快照收集 */
  function wrap<A>(tool: string, fn: (args: A) => Promise<CallToolResult> | CallToolResult) {
    return async (args: A, extra?: { signal?: AbortSignal }): Promise<CallToolResult> => {
      const startedAt = Date.now()
      rt.snapshot = null
      let result: CallToolResult
      try {
        if (extra?.signal?.aborted) throw new Error('调用已被客户端取消')
        result = await fn(args)
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        result = errorResult(message)
      }
      const ok = !result.isError
      const firstText = result.content?.[0]?.type === 'text' ? result.content[0].text : ''
      db.addAudit({
        tool,
        argsSummary: summarize(args),
        resultSummary: summarize(ok ? firstText : firstText || 'error'),
        ok,
        error: ok ? null : firstText.slice(0, 500),
        durationMs: Date.now() - startedAt,
        snapshot: rt.snapshot
      })
      return result
    }
  }

  async function ask(messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
    let acc = ''
    let finalText: string | null = null
    for await (const chunk of rt.provider.chat(messages, { ...sleepOpts, ...opts })) {
      if (chunk.type === 'delta') acc += chunk.text
      else if (chunk.type === 'done') finalText = chunk.text ?? acc
      else if (chunk.type === 'error') throw new Error(chunk.message)
    }
    return (finalText ?? acc).trim()
  }

  function templateView(t: TemplateRow): Record<string, unknown> {
    return {
      id: t.id,
      name: t.name,
      category: t.category,
      description: t.description,
      mode: t.mode,
      builtin: t.builtin,
      variables: t.variables,
      content: t.content,
      updatedAt: t.updatedAt
    }
  }

  function favoriteView(f: FavoriteRow): Record<string, unknown> {
    return { ...f, title: f.title, tags: f.tags }
  }

  function requireTemplate(idOrName: string): TemplateRow {
    const t = db.getTemplate(idOrName)
    if (!t) throw new Error(`模板不存在：${idOrName}（可先调用 list_templates 查看可用模板）`)
    return t
  }

  /** 解析模板 + 变量 → 实际要优化的文本 */
  function resolveTemplateText(templateRef: string, variables?: Record<string, unknown>, modeIn?: unknown): {
    text: string
    mode: OptimizeMode
    template: TemplateRow
  } {
    const tpl = requireTemplate(templateRef)
    const filled = fillTemplate(tpl.content, variables ?? {})
    if (filled.missing.length > 0) {
      throw new Error(
        `模板「${tpl.name}」缺少变量值：${filled.missing.join(', ')}。请在 variables 里补全后重试（模板变量：${tpl.variables.join(', ') || '无'}）。`
      )
    }
    return { text: filled.text, mode: asMode(modeIn, asMode(tpl.mode)), template: tpl }
  }

  const varsRecord = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))

  // ===== 优化类（8）=====

  server.registerTool(
    'optimize_prompt',
    {
      title: '优化提示词',
      description:
        '用豆包优化一段提示词（用户模式或系统模式）。可以直接给 text，或给 template（模板 id / 名称）+ variables 由模板生成文本。返回优化后的结果并写入历史记录。',
      inputSchema: {
        text: z.string().optional().describe('要优化的提示词原文（与 template 二选一）'),
        template: z.string().optional().describe('模板 id 或名称（可先用 list_templates 查询）'),
        variables: varsRecord.optional().describe('模板变量，如 {"topic":"杭州"}'),
        mode: z.enum(['basic-user', 'basic-system']).optional().describe('优化模式；不传时跟随模板或默认 basic-user'),
        deepThink: z.boolean().optional(),
        webSearch: z.boolean().optional(),
        newChat: z.boolean().optional()
      }
    },
    wrap('optimize_prompt', async (args: {
      text?: string
      template?: string
      variables?: Record<string, string | number | boolean>
      mode?: 'basic-user' | 'basic-system'
      deepThink?: boolean
      webSearch?: boolean
      newChat?: boolean
    }) => {
      let base = (args.text ?? '').trim()
      let mode = asMode(args.mode)
      let templateId: string | undefined
      if (args.template) {
        const r = resolveTemplateText(args.template, args.variables, args.mode)
        base = r.text
        mode = r.mode
        templateId = r.template.id
      }
      if (!base) return errorResult('缺少 text 或 template（两者至少给一个）')
      if (base.length > 20000) return errorResult('输入太长了（上限 20000 字）')
      const started = Date.now()
      const job = rt.optimize.runOptimizeAwait({
        text: base,
        mode,
        deepThink: args.deepThink,
        webSearch: args.webSearch,
        newChat: args.newChat ?? true
      })
      const out = await job.done
      if (out.status !== 'done') {
        return errorResult(out.error || `优化失败（${out.status}）`)
      }
      return textResult({
        historyId: job.historyId,
        status: out.status,
        mode,
        templateId,
        result: out.text,
        durationMs: Date.now() - started
      })
    })
  )

  server.registerTool(
    'optimize_message',
    {
      title: 'Pro 多轮优化',
      description:
        '把一整段多轮对话（user / assistant 交替）逐轮优化成更清晰、连贯的版本，返回改写后的多轮 JSON。',
      inputSchema: {
        messages: z
          .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() }))
          .min(1)
          .describe('多轮对话，按时间顺序'),
        mode: z.enum(['basic-user', 'basic-system']).optional()
      }
    },
    wrap('optimize_message', async (args: { messages: { role: 'user' | 'assistant'; content: string }[]; mode?: 'basic-user' | 'basic-system' }) => {
      const raw = await ask(buildProOptimizeMessages({ messages: args.messages, mode: asMode(args.mode) }))
      return llmResult(raw)
    })
  )

  server.registerTool(
    'iterate_prompt',
    {
      title: '迭代提示词',
      description: '基于上一版优化结果 + 一句修改意见，生成下一版提示词；结果会写入历史并保留版本链（parentId）。',
      inputSchema: {
        previous: z.string().min(1).describe('上一版结果'),
        feedback: z.string().min(1).describe('修改意见，例如“再短一点，加一个例子”'),
        mode: z.enum(['basic-user', 'basic-system']).optional(),
        parentId: z.string().optional().describe('上一版的历史记录 id（可选）'),
        newChat: z.boolean().optional()
      }
    },
    wrap('iterate_prompt', async (args: { previous: string; feedback: string; mode?: 'basic-user' | 'basic-system'; parentId?: string; newChat?: boolean }) => {
      const started = Date.now()
      const job = rt.optimize.runIterateAwait({
        parentId: args.parentId ?? null,
        previous: args.previous.trim(),
        feedback: args.feedback.trim(),
        mode: asMode(args.mode),
        newChat: args.newChat ?? true
      })
      const out = await job.done
      if (out.status !== 'done') return errorResult(out.error || `迭代失败（${out.status}）`)
      return textResult({ historyId: job.historyId, parentId: args.parentId ?? null, status: out.status, result: out.text, durationMs: Date.now() - started })
    })
  )

  server.registerTool(
    'evaluate_prompt',
    {
      title: '评测提示词',
      description: '从清晰度、具体性、背景、约束、输出格式、健壮性六个维度评测一段提示词，返回分数、优缺点与改进建议（JSON）。',
      inputSchema: {
        prompt: z.string().min(1),
        mode: z.enum(['basic-user', 'basic-system']).optional()
      }
    },
    wrap('evaluate_prompt', async (args: { prompt: string; mode?: 'basic-user' | 'basic-system' }) => {
      const raw = await ask(buildEvaluateMessages({ prompt: args.prompt, mode: asMode(args.mode) }))
      return llmResult(raw)
    })
  )

  server.registerTool(
    'rewrite_from_evaluation',
    {
      title: '按评测改写',
      description: '根据一段评测意见改写原提示词，只返回改写后的新版本文本。',
      inputSchema: {
        prompt: z.string().min(1),
        evaluation: z.string().min(1).describe('评测意见（可直接用 evaluate_prompt 的结果）'),
        mode: z.enum(['basic-user', 'basic-system']).optional()
      }
    },
    wrap('rewrite_from_evaluation', async (args: { prompt: string; evaluation: string; mode?: 'basic-user' | 'basic-system' }) => {
      const raw = await ask(buildRewriteFromEvaluationMessages({ prompt: args.prompt, evaluation: args.evaluation, mode: asMode(args.mode) }))
      return textResult({ result: raw })
    })
  )

  server.registerTool(
    'compare_prompt',
    {
      title: '对比两版提示词',
      description: '客观对比 A、B 两版提示词：逐维度打分、说明理由、给出赢家与融合建议（JSON）。',
      inputSchema: {
        a: z.string().min(1),
        b: z.string().min(1),
        criteria: z.array(z.string()).optional().describe('自定义对比维度（可选）'),
        mode: z.enum(['basic-user', 'basic-system']).optional()
      }
    },
    wrap('compare_prompt', async (args: { a: string; b: string; criteria?: string[]; mode?: 'basic-user' | 'basic-system' }) => {
      const raw = await ask(buildCompareMessages({ a: args.a, b: args.b, criteria: args.criteria, mode: asMode(args.mode) }))
      return llmResult(raw)
    })
  )

  server.registerTool(
    'extract_variables',
    {
      title: '提取变量',
      description: '找出提示词里适合做成变量的部分，返回变量清单（名称/类型/说明/示例）与带 {{变量}} 的模板（JSON）。',
      inputSchema: { prompt: z.string().min(1) }
    },
    wrap('extract_variables', async (args: { prompt: string }) => {
      const raw = await ask(buildExtractVariablesMessages({ prompt: args.prompt }))
      const parsed = coerceJson(raw)
      if (parsed !== null) return textResult({ result: parsed, regexVariables: extractVariables(args.prompt), raw })
      return textResult({ result: raw, regexVariables: extractVariables(args.prompt) })
    })
  )

  server.registerTool(
    'generate_variable_values',
    {
      title: '生成变量值',
      description: '为提示词模板里的一组变量生成互相协调的示例值（JSON：{values, scenario}）。',
      inputSchema: {
        prompt: z.string().min(1).describe('带 {{变量}} 的模板'),
        variables: z
          .array(z.union([z.string(), z.object({ name: z.string(), description: z.string().optional(), hint: z.string().optional() })]))
          .min(1),
        context: z.string().optional().describe('指定场景（可选）')
      }
    },
    wrap('generate_variable_values', async (args: {
      prompt: string
      variables: (string | { name: string; description?: string; hint?: string })[]
      context?: string
    }) => {
      const normalizedVars = args.variables.map((v) => (typeof v === 'string' ? { name: v } : v))
      const raw = await ask(buildGenerateVariableValuesMessages({ prompt: args.prompt, variables: normalizedVars, context: args.context }))
      return llmResult(raw)
    })
  )

  // ===== 模板类（4）=====

  server.registerTool(
    'list_templates',
    {
      title: '列出模板',
      description: '列出全部提示词模板（内置 + 自定义），可按分类过滤。',
      inputSchema: { category: z.string().optional() }
    },
    wrap('list_templates', (args: { category?: string }) => {
      const all = db.listTemplates()
      const filtered = args.category ? all.filter((t) => t.category === args.category) : all
      const categories = [...new Set(all.map((t) => t.category))]
      return textResult({ count: filtered.length, categories, templates: filtered.map(templateView) })
    })
  )

  server.registerTool(
    'get_template',
    {
      title: '获取模板',
      description: '按 id 或名称取一个模板的完整内容与变量列表。',
      inputSchema: { idOrName: z.string().min(1) }
    },
    wrap('get_template', (args: { idOrName: string }) => {
      if (!db.getTemplate(args.idOrName)) return errorResult(`模板不存在：${args.idOrName}`)
      return textResult(templateView(requireTemplate(args.idOrName)))
    })
  )

  server.registerTool(
    'save_template',
    {
      title: '保存模板',
      description: '新建或更新一个自定义模板（内置模板不可改）。不给 id 时新建；id 以 user: 开头或自定义。返回保存后的模板。',
      inputSchema: {
        id: z.string().optional(),
        name: z.string().min(1),
        content: z.string().min(1).describe('模板正文，可用 {{变量}} 占位'),
        category: z.string().optional(),
        description: z.string().optional(),
        mode: z.enum(['basic-user', 'basic-system']).optional()
      }
    },
    wrap('save_template', (args: { id?: string; name: string; content: string; category?: string; description?: string; mode?: 'basic-user' | 'basic-system' }) => {
      const before = args.id ? db.getTemplate(args.id) : null
      if (before && before.builtin) return errorResult(`内置模板不可修改（id=${before.id}）；请不带 id 另存为自定义模板`)
      const saved = db.saveTemplate(args)
      rt.snapshot = before
        ? { table: 'templates', op: 'update', id: saved.id, before: before as unknown as Record<string, unknown> }
        : { table: 'templates', op: 'create', id: saved.id, before: null }
      return textResult(templateView(saved))
    })
  )

  server.registerTool(
    'delete_template',
    {
      title: '删除模板',
      description: '删除一个自定义模板（内置模板不可删）。',
      inputSchema: { id: z.string().min(1) }
    },
    wrap('delete_template', (args: { id: string }) => {
      const before = db.getTemplate(args.id)
      const r = db.deleteTemplate(args.id)
      if (!r.ok) {
        if (r.reason === 'builtin') return errorResult('内置模板不可删除')
        return errorResult(`模板不存在：${args.id}`)
      }
      if (before) rt.snapshot = { table: 'templates', op: 'delete', id: before.id, before: before as unknown as Record<string, unknown> }
      return textResult({ ok: true, deletedId: args.id })
    })
  )

  // ===== 收藏类（5）=====

  server.registerTool(
    'search_favorites',
    {
      title: '搜索收藏',
      description: '按关键词（空格分隔，AND 关系）搜索收藏的提示词；不传 query 时列出最新收藏。',
      inputSchema: {
        query: z.string().optional(),
        category: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional()
      }
    },
    wrap('search_favorites', (args: { query?: string; category?: string; limit?: number }) => {
      const limit = Math.min(Math.max(1, Math.floor(args.limit ?? 20)), 100)
      const items = args.query?.trim()
        ? db.searchFavorites(args.query, limit, args.category ?? null)
        : db.listFavorites(limit, 0, args.category ?? null)
      return textResult({ count: items.length, categories: db.listFavoriteCategories(), favorites: items.map(favoriteView) })
    })
  )

  server.registerTool(
    'get_favorite',
    {
      title: '获取收藏',
      description: '按 id 取一条收藏的完整内容。',
      inputSchema: { id: z.string().min(1) }
    },
    wrap('get_favorite', (args: { id: string }) => {
      const f = db.getFavorite(args.id)
      if (!f) return errorResult(`收藏不存在：${args.id}`)
      return textResult(favoriteView(f))
    })
  )

  server.registerTool(
    'add_favorite',
    {
      title: '新增收藏',
      description: '把一条提示词收藏起来（可带分类、标签）。返回新建的收藏记录。',
      inputSchema: {
        title: z.string().min(1).describe('标题'),
        content: z.string().min(1).describe('提示词正文'),
        mode: z.enum(['basic-user', 'basic-system']).optional(),
        category: z.string().optional(),
        tags: z.array(z.string()).optional()
      }
    },
    wrap('add_favorite', (args: { title: string; content: string; mode?: 'basic-user' | 'basic-system'; category?: string; tags?: string[] }) => {
      const row = db.addFavorite({ ...args, source: 'mcp' })
      rt.snapshot = { table: 'favorites', op: 'create', id: row.id, before: null }
      return textResult({ ok: true, favorite: favoriteView(row), categories: db.listFavoriteCategories() })
    })
  )

  server.registerTool(
    'update_favorite',
    {
      title: '更新收藏',
      description: '更新一条收藏的标题 / 内容 / 模式 / 分类 / 标签（未给的字段保持不变；版本号 +1）。',
      inputSchema: {
        id: z.string().min(1),
        title: z.string().optional(),
        content: z.string().optional(),
        mode: z.enum(['basic-user', 'basic-system']).optional(),
        category: z.string().nullable().optional(),
        tags: z.array(z.string()).optional()
      }
    },
    wrap('update_favorite', (args: { id: string; title?: string; content?: string; mode?: 'basic-user' | 'basic-system'; category?: string | null; tags?: string[] }) => {
      const before = db.getFavorite(args.id)
      if (!before) return errorResult(`收藏不存在：${args.id}`)
      const after = db.updateFavorite(args.id, {
        title: args.title,
        content: args.content,
        mode: args.mode,
        category: args.category,
        tags: args.tags
      })
      if (!after) return errorResult(`更新失败：${args.id}`)
      rt.snapshot = { table: 'favorites', op: 'update', id: args.id, before: before as unknown as Record<string, unknown> }
      return textResult({ ok: true, favorite: favoriteView(after) })
    })
  )

  server.registerTool(
    'delete_favorite',
    {
      title: '删除收藏',
      description: '按 id 删除一条收藏。',
      inputSchema: { id: z.string().min(1) }
    },
    wrap('delete_favorite', (args: { id: string }) => {
      const before = db.getFavorite(args.id)
      if (!before) return errorResult(`收藏不存在：${args.id}`)
      const ok = db.deleteFavorite(args.id)
      if (!ok) return errorResult(`删除失败：${args.id}`)
      rt.snapshot = { table: 'favorites', op: 'delete', id: args.id, before: before as unknown as Record<string, unknown> }
      return textResult({ ok: true, deletedId: args.id, categories: db.listFavoriteCategories() })
    })
  )

  // ===== 历史类（2）=====

  server.registerTool(
    'list_history',
    {
      title: '列出历史记录',
      description: '列出本机历史优化 / 迭代记录（最新的在前），可按上下文过滤。',
      inputSchema: {
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
        contextId: z.string().optional().describe('只看某个上下文下的记录')
      }
    },
    wrap('list_history', (args: { limit?: number; offset?: number; contextId?: string }) => {
      const limit = Math.min(Math.max(1, Math.floor(args.limit ?? 20)), 200)
      const offset = Math.max(0, Math.floor(args.offset ?? 0))
      const rows = db.listHistory(limit, offset, args.contextId)
      return textResult({
        count: rows.length,
        activeContextId: db.getActiveContextId(),
        history: rows.map((r) => ({
          id: r.id,
          parentId: r.parentId,
          contextId: r.contextId,
          kind: r.kind,
          mode: r.mode,
          status: r.status,
          inputPreview: r.input.replace(/\s+/g, ' ').slice(0, 120),
          outputPreview: r.output.replace(/\s+/g, ' ').slice(0, 120),
          durationMs: r.durationMs,
          createdAt: r.createdAt
        }))
      })
    })
  )

  server.registerTool(
    'get_history',
    {
      title: '获取历史详情',
      description: '按 id 取一条历史记录的完整输入、输出与状态。',
      inputSchema: { id: z.string().min(1) }
    },
    wrap('get_history', (args: { id: string }) => {
      const row = db.getHistory(args.id)
      if (!row) return errorResult(`历史记录不存在：${args.id}`)
      return textResult(row)
    })
  )

  // ===== 上下文类（3）=====

  server.registerTool(
    'list_contexts',
    {
      title: '列出上下文',
      description: '列出全部上下文（项目）以及当前激活的上下文。',
      inputSchema: {}
    },
    wrap('list_contexts', () => {
      return textResult({ activeContextId: db.getActiveContextId(), contexts: db.listContexts() })
    })
  )

  server.registerTool(
    'create_context',
    {
      title: '新建上下文',
      description: '新建一个上下文（项目），用于把历史记录分组。',
      inputSchema: {
        name: z.string().min(1),
        description: z.string().optional()
      }
    },
    wrap('create_context', (args: { name: string; description?: string }) => {
      const ctx = db.createContext(args.name, args.description ?? '')
      rt.snapshot = { table: 'contexts', op: 'create', id: ctx.id, before: null }
      return textResult({ ok: true, context: ctx, activeContextId: db.getActiveContextId() })
    })
  )

  server.registerTool(
    'switch_context',
    {
      title: '切换上下文',
      description: '按 id 或名称切换当前激活的上下文（之后的历史记录默认归到它下面）。',
      inputSchema: { idOrName: z.string().min(1) }
    },
    wrap('switch_context', (args: { idOrName: string }) => {
      const ctx = db.getContext(args.idOrName) ?? db.getContextByName(args.idOrName.trim())
      if (!ctx) return errorResult(`上下文不存在：${args.idOrName}（可用 list_contexts 查看）`)
      const prev = db.getSetting<string | null>('context.activeId', null)
      db.setActiveContext(ctx.id)
      rt.snapshot = { table: 'settings', op: 'update', id: 'context.activeId', before: { value: prev } }
      return textResult({ ok: true, activeContextId: ctx.id, context: ctx })
    })
  )

  // ===== 图像 / 视频（4）=====

  server.registerTool(
    'optimize_image_prompt',
    {
      title: '优化图像提示词',
      description: '把一句画面描述改写成可直接用于文生图模型的提示词（英文为主 + 精简版），走当前选中的模型。',
      inputSchema: {
        text: z.string().min(1).describe('画面描述'),
        style: z.string().optional(),
        ratio: z.string().optional(),
        usage: z.string().optional()
      }
    },
    wrap('optimize_image_prompt', async (args: { text: string; style?: string; ratio?: string; usage?: string }) => {
      const raw = await ask(buildImagePromptMessages(args))
      return textResult({ result: raw })
    })
  )

  server.registerTool(
    'optimize_video_prompt',
    {
      title: '优化视频提示词',
      description: '把视频内容描述改写成带镜头、运动、时长、风格说明的文生视频提示词（走当前选中的模型）。',
      inputSchema: {
        text: z.string().min(1).describe('视频内容描述'),
        duration: z.union([z.number(), z.string()]).optional(),
        style: z.string().optional(),
        platform: z.string().optional()
      }
    },
    wrap('optimize_video_prompt', async (args: { text: string; duration?: number | string; style?: string; platform?: string }) => {
      const raw = await ask(buildVideoPromptMessages(args))
      return textResult({ result: raw })
    })
  )

  const imgVideoUnsupported = (tool: string, hint: string): CallToolResult =>
    errorResult(
      `${tool} 尚未接入：v0.3.1 只提供提示词优化（${hint}），真正调用豆包生图/生视频将在 v0.5.0 接入。请先调用 ${hint} 生成提示词，再到豆包网页里手动生成。`
    )

  server.registerTool(
    'generate_image',
    {
      title: '生成图片（占位）',
      description: '【v0.3.1 占位】真正调用生图在 v0.5.0 接入；当前调用会返回明确错误，请改用 optimize_image_prompt。',
      inputSchema: {
        prompt: z.string().min(1),
        ratio: z.string().optional(),
        count: z.number().int().min(1).max(4).optional()
      }
    },
    wrap('generate_image', async () => imgVideoUnsupported('generate_image', 'optimize_image_prompt'))
  )

  server.registerTool(
    'generate_video',
    {
      title: '生成视频（占位）',
      description: '【v0.3.1 占位】真正调用生视频在 v0.5.0 接入；当前调用会返回明确错误，请改用 optimize_video_prompt。',
      inputSchema: {
        prompt: z.string().min(1),
        duration: z.union([z.number(), z.string()]).optional()
      }
    },
    wrap('generate_video', async () => imgVideoUnsupported('generate_video', 'optimize_video_prompt'))
  )

  // ===== 系统类（4）=====

  server.registerTool(
    'get_status',
    {
      title: '获取运行状态',
      description: '返回 PromptDock 当前运行状态：版本、豆包登录状态、MCP 服务、活跃任务与数据条数。',
      inputSchema: {}
    },
    wrap('get_status', async () => {
      const ds = await rt.doubaoStatus()
      const mcp = rt.mcpInfo()
      const router = rt.provider as unknown as { describeActive?: () => { id: string; name: string }; getReasoning?: () => string }
      return textResult({
        app: rt.appInfo.name,
        version: rt.appInfo.version,
        provider: { id: rt.provider.id, name: rt.provider.name, capabilities: rt.provider.capabilities },
        activeModel: router.describeActive?.() ?? null,
        doubaoReasoning: router.getReasoning?.() ?? 'auto',
        doubao: { viewCreated: ds.viewCreated, loaded: ds.loaded, loggedIn: ds.loggedIn, loginBy: ds.loginBy },
        mcp: { running: mcp.running, port: mcp.port, url: mcp.url },
        activeJobs: rt.optimize.listActiveJobs().length,
        counts: {
          history: db.listHistory(1000, 0).length,
          favorites: db.listFavorites(1000, 0).length,
          templates: db.listTemplates().length,
          contexts: db.listContexts().length
        },
        activeContextId: db.getActiveContextId()
      })
    })
  )

  server.registerTool(
    'list_models',
    {
      title: '列出模型',
      description: '列出模型中心可用的全部模型：豆包账号模型（内嵌豆包网页工作模式菜单）+ 已配置 API 服务商的模型；并标出当前选中的模型。',
      inputSchema: {}
    },
    wrap('list_models', async () => {
      const models = await rt.provider.listModels()
      const router = rt.provider as unknown as {
        getSelectedId?: () => string
        describeActive?: () => { id: string; name: string }
      }
      return textResult({
        provider: rt.provider.id,
        selected: router.getSelectedId?.() ?? null,
        activeModel: router.describeActive?.() ?? null,
        models
      })
    })
  )

  const SETTING_KEYS = [
    'optimize.defaultMode',
    'optimize.deepThink',
    'optimize.webSearch',
    'optimize.newChat',
    'models.selected',
    'models.doubao.reasoning'
  ] as const

  server.registerTool(
    'set_setting',
    {
      title: '修改设置',
      description: `修改一个允许通过 MCP 修改的设置项（${SETTING_KEYS.join(' / ')}）。models.selected 用 list_models 返回的模型 id；models.doubao.reasoning 为 auto / low / medium / high。返回全部设置（不含 API Key）。`,
      inputSchema: {
        key: z.string().min(1),
        value: z.union([z.string(), z.boolean(), z.number()])
      }
    },
    wrap('set_setting', (args: { key: string; value: string | boolean | number }) => {
      if (!(SETTING_KEYS as readonly string[]).includes(args.key)) {
        return errorResult(`不允许通过 MCP 修改设置项：${args.key}（可改：${SETTING_KEYS.join(', ')}；API Key 请到软件设置页的「模型中心」填写，MCP 服务配置请到 MCP 面板修改）`)
      }
      if (args.key === 'optimize.defaultMode') {
        if (args.value !== 'basic-user' && args.value !== 'basic-system') return errorResult('optimize.defaultMode 只能是 basic-user 或 basic-system')
        const prev = db.getSetting<unknown>(args.key, undefined)
        db.setSetting(args.key, args.value)
        rt.snapshot = { table: 'settings', op: 'update', id: args.key, before: prev === undefined ? null : { value: prev } }
        return textResult({ ok: true, key: args.key, value: args.value, settings: db.publicSettings() })
      }
      if (args.key === 'models.selected') {
        if (typeof args.value !== 'string') return errorResult('models.selected 需要一个模型 id 字符串（doubao:<key> 或 api:<服务商>:<模型>）')
        const prev = db.getSetting<string | null>(args.key, null)
        const router = rt.provider as unknown as { setSelected?: (id: string) => void }
        try {
          router.setSelected?.(args.value)
        } catch (e) {
          return errorResult(e instanceof Error ? e.message : String(e))
        }
        rt.snapshot = { table: 'settings', op: 'update', id: args.key, before: prev === null ? null : { value: prev } }
        return textResult({ ok: true, key: args.key, value: args.value, settings: db.publicSettings() })
      }
      if (args.key === 'models.doubao.reasoning') {
        if (typeof args.value !== 'string' || !['auto', 'low', 'medium', 'high'].includes(args.value)) {
          return errorResult('models.doubao.reasoning 只能是 auto / low / medium / high')
        }
        const prev = db.getSetting<unknown>(args.key, undefined)
        db.setSetting(args.key, args.value)
        rt.snapshot = { table: 'settings', op: 'update', id: args.key, before: prev === undefined ? null : { value: prev } }
        return textResult({ ok: true, key: args.key, value: args.value, settings: db.publicSettings() })
      }
      if (typeof args.value !== 'boolean') {
        return errorResult(`${args.key} 需要一个布尔值（true / false）`)
      }
      const prev = db.getSetting<unknown>(args.key, undefined)
      db.setSetting(args.key, args.value)
      rt.snapshot = { table: 'settings', op: 'update', id: args.key, before: prev === undefined ? null : { value: prev } }
      return textResult({ ok: true, key: args.key, value: args.value, settings: db.publicSettings() })
    })
  )

  server.registerTool(
    'export_data',
    {
      title: '导出数据',
      description: '把历史、收藏、自定义模板、上下文与设置导出为一个 JSON 文件，返回文件路径与条数。',
      inputSchema: {
        dir: z.string().optional().describe('导出目录（可选；默认数据目录下的 exports）')
      }
    },
    wrap('export_data', (args: { dir?: string }) => {
      const outDir = args.dir?.trim() || join(rt.appInfo.dataDir, 'exports')
      mkdirSync(outDir, { recursive: true })
      const file = join(outDir, `promptdock-export-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
      const payload = {
        app: rt.appInfo.name,
        version: rt.appInfo.version,
        exportedAt: new Date().toISOString(),
        history: db.listHistory(5000, 0),
        favorites: db.listFavorites(5000, 0),
        templates: db.listTemplates().filter((t) => !t.builtin),
        contexts: db.listContexts(),
        settings: db.publicSettings()
      }
      writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8')
      return textResult({
        ok: true,
        file,
        counts: {
          history: payload.history.length,
          favorites: payload.favorites.length,
          templates: payload.templates.length,
          contexts: payload.contexts.length
        }
      })
    })
  )

  return toolsCount
}

/** 供 server.ts 断言工具数量：应该等于 30 */
export const toolsCount = 30

/** 资源与提示词（Resources / Prompts）注册 */
export function registerResourcesAndPrompts(server: McpServer, rt: ToolRuntime): void {
  const db = rt.db

  server.registerResource(
    'templates',
    'promptdock://templates',
    {
      title: 'PromptDock 模板库',
      description: '全部提示词模板（内置 + 自定义）的 JSON 列表',
      mimeType: 'application/json'
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(db.listTemplates(), null, 2)
        }
      ]
    })
  )

  server.registerResource(
    'favorites',
    'promptdock://favorites',
    {
      title: 'PromptDock 收藏夹',
      description: '全部收藏提示词的 JSON 列表',
      mimeType: 'application/json'
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(db.listFavorites(200, 0), null, 2)
        }
      ]
    })
  )

  // 每个内置模板注册为一个 MCP Prompt（名字做字符清洗：只留 [a-zA-Z0-9_-]）
  const sanitize = (s: string): string => s.replace(/[^A-Za-z0-9_-]/g, '_')
  for (const tpl of BUILTIN_TEMPLATES as PromptTemplate[]) {
    const name = sanitize(tpl.id)
    const argsSchema: Record<string, z.ZodString> = {}
    for (const v of extractVariables(tpl.content)) {
      argsSchema[v] = z.string().describe(`模板变量 {{${v}}}`)
    }
    server.registerPrompt(
      name,
      {
        title: tpl.name,
        description: `${tpl.description}（分类：${tpl.category}）`,
        argsSchema
      },
      async (args: Record<string, string | undefined>) => {
        const values: Record<string, string> = {}
        for (const [k, v] of Object.entries(args ?? {})) values[k] = String(v ?? '')
        const filled = fillTemplate(tpl.content, values)
        return {
          description: `${tpl.name}（PromptDock 内置模板）`,
          messages: [
            {
              role: 'user' as const,
              content: { type: 'text' as const, text: filled.text }
            }
          ]
        }
      }
    )
  }
}

export function newToolRuntime(init: Omit<ToolRuntime, 'snapshot'>): ToolRuntime {
  return { ...init, snapshot: null, db: init.db }
}

/** 生成一个 64 位十六进制随机令牌 */
export function newMcpToken(): string {
  // 32 字节 → 64 hex chars
  return Array.from({ length: 4 }, () => randomUUID().replace(/-/g, '')).join('')
}