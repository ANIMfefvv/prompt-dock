import { safeStorage } from 'electron'
import type { ChatMessage, ChatOptions, Chunk, LlmProvider, ModelInfo, ProviderCapabilities, ReasoningLevel } from '@promptdock/core'
import type { AppDb } from '../db'
import type { DoubaoModelInfo, DoubaoWebDriver } from '../doubao/driver'
import type { DoubaoWebProvider } from './doubao-web'
import { ApiEndpointClient } from './api-client'
import { GROUP_LABEL, PROVIDER_PRESETS, getPreset, type ProviderGroup, type ProviderPreset } from './catalog'

/**
 * 模型路由（统一模型层）：
 *  - 豆包账号模型（doubao:<key>）：走内嵌豆包网页「工作」模式，选模型、可选推理强度，消耗豆包个人账号额度
 *  - API 模型（api:<providerId>:<model>）：走各服务商 API（OpenAI 兼容 / Anthropic / Gemini），Key 用 safeStorage 加密存本机
 * 界面、优化服务与 MCP 工具全部经由这里选模型与发起对话。
 */

export const K_SELECTED = 'models.selected'
export const K_REASONING = 'models.doubao.reasoning'
export const K_DOUBAO_CACHE = 'models.doubao.cache'
export const K_PROVIDERS = 'providers.config'

const DEFAULT_MODEL_ID = 'doubao:~自动'

export interface DoubaoModelView {
  id: string
  key: string
  name: string
  tag: string | null
  order: number
}

export interface DoubaoCache {
  models: DoubaoModelView[]
  updatedAt: number | null
}

interface ProviderConfig {
  baseUrl: string
  apiKeyEnc: string | null
  apiKeyPlain: string | null
  models: string[]
  available: string[]
  addedAt: number
  updatedAt: number
}

export interface ProviderView {
  id: string
  name: string
  group: ProviderGroup
  groupLabel: string
  protocol: ProviderPreset['protocol']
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

export interface ApiModelOption {
  id: string
  providerId: string
  providerName: string
  model: string
  group: ProviderGroup
}

export interface ModelsOverview {
  selected: string
  selectedName: string
  selectedTag: string | null
  selectedProvider: 'doubao' | 'api'
  reasoning: ReasoningLevel
  doubao: DoubaoCache
  providers: ProviderView[]
  apiModels: ApiModelOption[]
}

export interface ResolvedModel {
  id: string
  providerId: string
  providerName: string
  /** 展示 / 记录到历史里的模型名：豆包为菜单里的模型名，API 为模型 id */
  name: string
  doubao?: { key: string; name: string }
  api?: { preset: ProviderPreset; baseUrl: string; apiKey: string; model: string }
}

export interface TestResult {
  ok: boolean
  message: string
  latencyMs: number
}

function isReasoning(v: unknown): v is ReasoningLevel {
  return v === 'auto' || v === 'low' || v === 'medium' || v === 'high'
}

function dedupe(list: string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const s of list) {
    const t = String(s || '').trim()
    if (!t || seen.has(t)) continue
    seen.add(t)
    out.push(t)
    if (out.length >= 500) break
  }
  return out
}

function maskKey(key: string): string {
  const k = key.trim()
  if (k.length <= 4) return '••••'
  if (k.length <= 10) return '••••' + k.slice(-2)
  return '••••••••' + k.slice(-4)
}

export class ModelRouter implements LlmProvider {
  readonly id = 'router'
  readonly name = '模型中心'
  readonly capabilities: ProviderCapabilities = {
    text: true,
    stream: true,
    deepThink: true,
    webSearch: true,
    vision: false,
    imageGen: false,
    videoGen: false
  }

  constructor(
    private readonly db: AppDb,
    private readonly doubao: DoubaoWebProvider,
    private readonly driver: DoubaoWebDriver
  ) {}

  // ---------- 配置存取 ----------

  private configs(): Record<string, ProviderConfig> {
    const raw = this.db.getSetting<Record<string, ProviderConfig>>(K_PROVIDERS, {})
    return raw && typeof raw === 'object' ? raw : {}
  }

  private writeConfigs(cfg: Record<string, ProviderConfig>): void {
    this.db.setSetting(K_PROVIDERS, cfg)
  }

  private encryptKey(key: string): { apiKeyEnc: string | null; apiKeyPlain: string | null } {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        return { apiKeyEnc: safeStorage.encryptString(key).toString('base64'), apiKeyPlain: null }
      }
    } catch {
      /* 退化为明文（仅本机） */
    }
    return { apiKeyEnc: null, apiKeyPlain: key }
  }

  private decryptKey(cfg: ProviderConfig): string {
    if (cfg.apiKeyEnc) {
      try {
        return safeStorage.decryptString(Buffer.from(cfg.apiKeyEnc, 'base64'))
      } catch {
        return ''
      }
    }
    return cfg.apiKeyPlain ?? ''
  }

  getDoubaoCache(): DoubaoCache {
    const c = this.db.getSetting<Partial<DoubaoCache> | null>(K_DOUBAO_CACHE, null)
    const models = Array.isArray(c?.models)
      ? c.models
          .filter((m): m is DoubaoModelView => !!m && typeof m.id === 'string' && typeof m.name === 'string')
          .map((m, i) => ({ id: m.id, key: m.key || m.id.replace(/^doubao:/, ''), name: m.name, tag: m.tag ?? null, order: typeof m.order === 'number' ? m.order : i }))
      : []
    return { models, updatedAt: typeof c?.updatedAt === 'number' ? c.updatedAt : null }
  }

  getSelectedId(): string {
    const s = this.db.getSetting<string>(K_SELECTED, '')
    if (typeof s === 'string' && /^(doubao|api):/.test(s)) return s
    return DEFAULT_MODEL_ID
  }

  setSelected(id: string): void {
    if (typeof id !== 'string' || !/^(doubao|api):/.test(id)) throw new Error('模型 id 格式不正确')
    if (id.startsWith('api:')) {
      const { providerId, model } = this.splitApiId(id)
      const preset = getPreset(providerId)
      if (!preset) throw new Error(`未知的 API 服务商：${providerId}`)
      const cfg = this.configs()[providerId]
      if (!cfg) throw new Error(`服务商「${preset.name}」还没配置，请到 设置 → 模型中心 接入`)
      if (!model) throw new Error('缺少模型名')
    }
    this.db.setSetting(K_SELECTED, id)
  }

  getReasoning(): ReasoningLevel {
    const r = this.db.getSetting<string>(K_REASONING, 'auto')
    return isReasoning(r) ? r : 'auto'
  }

  setReasoning(level: ReasoningLevel): ReasoningLevel {
    if (!isReasoning(level)) throw new Error('推理强度只能是 auto / low / medium / high')
    this.db.setSetting(K_REASONING, level)
    return level
  }

  // ---------- 模型解析 ----------

  private splitApiId(id: string): { providerId: string; model: string } {
    const rest = id.slice('api:'.length)
    const idx = rest.indexOf(':')
    if (idx <= 0) throw new Error(`无法识别的 API 模型 id：${id}`)
    return { providerId: rest.slice(0, idx), model: rest.slice(idx + 1) }
  }

  resolveModel(id?: string): ResolvedModel {
    const mid = typeof id === 'string' && /^(doubao|api):/.test(id) ? id : this.getSelectedId()
    if (mid.startsWith('doubao:')) {
      const key = mid.slice('doubao:'.length)
      const m = this.getDoubaoCache().models.find((x) => x.id === mid || x.key === key)
      const name = m?.name ?? (key.startsWith('~') ? key.slice(1) : key)
      return { id: mid, providerId: 'doubao-web', providerName: '豆包账号', name, doubao: { key: m?.key ?? key, name } }
    }
    const { providerId, model } = this.splitApiId(mid)
    const preset = getPreset(providerId)
    if (!preset) throw new Error(`未知的 API 服务商：${providerId}`)
    const cfg = this.configs()[providerId]
    if (!cfg) throw new Error(`服务商「${preset.name}」还没配置：请到 设置 → 模型中心 接入 API Key`)
    return {
      id: mid,
      providerId,
      providerName: preset.name,
      name: model,
      api: { preset, baseUrl: cfg.baseUrl || preset.baseUrl, apiKey: this.decryptKey(cfg), model }
    }
  }

  // ---------- 概览 / 目录 ----------

  private providerViews(): ProviderView[] {
    const cfg = this.configs()
    return PROVIDER_PRESETS.map((p) => {
      const c = cfg[p.id]
      const key = c ? this.decryptKey(c) : ''
      return {
        id: p.id,
        name: p.name,
        group: p.group,
        groupLabel: GROUP_LABEL[p.group],
        protocol: p.protocol,
        baseUrl: c?.baseUrl || p.baseUrl,
        defaultBaseUrl: p.baseUrl,
        keyUrl: p.keyUrl ?? null,
        hint: p.hint,
        requiresKey: p.requiresKey,
        authHeader: p.authHeader ?? 'bearer',
        suggestedModels: p.models,
        configured: !!c,
        hasKey: !!key,
        keyMask: key ? maskKey(key) : null,
        models: c?.models ?? [],
        available: c?.available ?? []
      }
    })
  }

  apiModelOptions(): ApiModelOption[] {
    const cfg = this.configs()
    const out: ApiModelOption[] = []
    for (const p of PROVIDER_PRESETS) {
      const c = cfg[p.id]
      if (!c) continue
      for (const m of c.models) {
        out.push({ id: `api:${p.id}:${m}`, providerId: p.id, providerName: p.name, model: m, group: p.group })
      }
    }
    return out
  }

  overview(): ModelsOverview {
    const selected = this.getSelectedId()
    const dcache = this.getDoubaoCache()
    let selectedName = ''
    let selectedTag: string | null = null
    let selectedProvider: 'doubao' | 'api' = 'doubao'
    try {
      const r = this.resolveModel(selected)
      selectedProvider = r.doubao ? 'doubao' : 'api'
      if (r.doubao) {
        selectedName = r.name
        selectedTag = dcache.models.find((m) => m.id === r.id || m.key === r.doubao?.key)?.tag ?? null
      } else {
        selectedName = `${r.providerName} · ${r.name}`
      }
    } catch {
      selectedName = selected.startsWith('doubao:') ? selected.slice(7).replace(/^~/, '') : '模型不可用'
    }
    return {
      selected,
      selectedName,
      selectedTag,
      selectedProvider,
      reasoning: this.getReasoning(),
      doubao: dcache,
      providers: this.providerViews(),
      apiModels: this.apiModelOptions()
    }
  }

  async refreshDoubaoModels(): Promise<DoubaoCache> {
    const list: DoubaoModelInfo[] = await this.driver.listModels()
    const models: DoubaoModelView[] = list.map((m, i) => ({ id: m.id, key: m.key, name: m.name, tag: m.tag ?? null, order: typeof m.order === 'number' ? m.order : i }))
    const cache: DoubaoCache = { models, updatedAt: Date.now() }
    this.db.setSetting(K_DOUBAO_CACHE, cache)
    return cache
  }

  // ---------- 服务商配置 ----------

  saveProvider(id: string, patch: { apiKey?: string; baseUrl?: string; models?: string[]; clearKey?: boolean }): void {
    const preset = getPreset(id)
    if (!preset) throw new Error(`未知的 API 服务商：${id}`)
    const all = this.configs()
    const now = Date.now()
    const cur: ProviderConfig = all[id] ?? {
      baseUrl: preset.baseUrl,
      apiKeyEnc: null,
      apiKeyPlain: null,
      models: [],
      available: [],
      addedAt: now,
      updatedAt: now
    }
    const next: ProviderConfig = { ...cur, updatedAt: now }
    if (patch.baseUrl !== undefined) next.baseUrl = String(patch.baseUrl || '').trim()
    if (patch.clearKey === true) {
      next.apiKeyEnc = null
      next.apiKeyPlain = null
    } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim() !== '') {
      const enc = this.encryptKey(patch.apiKey.trim())
      next.apiKeyEnc = enc.apiKeyEnc
      next.apiKeyPlain = enc.apiKeyPlain
    }
    if (patch.models !== undefined) next.models = dedupe(patch.models)
    if (patch.models === undefined && !all[id] && next.models.length === 0) next.models = dedupe(preset.models)
    if (!(next.baseUrl || '').trim()) throw new Error('请填写 Base URL（接口地址）')
    const hasKey = !!(next.apiKeyEnc || next.apiKeyPlain)
    if (preset.requiresKey && !hasKey) throw new Error('请填写 API Key')
    all[id] = next
    this.writeConfigs(all)
  }

  removeProvider(id: string): void {
    const all = this.configs()
    if (!all[id]) return
    delete all[id]
    this.writeConfigs(all)
    const sel = this.getSelectedId()
    if (sel.startsWith(`api:${id}:`)) this.db.setSetting(K_SELECTED, DEFAULT_MODEL_ID)
  }

  /**
   * 拉取服务商模型列表：成功后写入 available（候选池）；
   * 若 enabled 为空（或 replaceModels=true），把「预置建议里且在线列表里有的」或预置建议加入可选模型。
   */
  async fetchModels(id: string, replace = false): Promise<{ models: string[]; available: string[]; live: boolean; note: string }> {
    const preset = getPreset(id)
    if (!preset) throw new Error(`未知的 API 服务商：${id}`)
    const all = this.configs()
    const cfg = all[id]
    if (!cfg) throw new Error(`请先保存「${preset.name}」的配置`)
    const client = new ApiEndpointClient({ preset, baseUrl: cfg.baseUrl || preset.baseUrl, apiKey: this.decryptKey(cfg) })
    let live: string[] = []
    let note = ''
    try {
      live = dedupe(await client.listModels(20_000))
    } catch (e: unknown) {
      note = e instanceof Error ? e.message : String(e)
    }
    const next: ProviderConfig = { ...cfg, updatedAt: Date.now() }
    if (live.length > 0) {
      next.available = live
      const pool = new Set(live)
      if (replace) next.models = []
      if (next.models.length === 0) {
        const fromPreset = preset.models.filter((m) => pool.has(m))
        next.models = fromPreset.length > 0 ? fromPreset : live.slice(0, 3)
      }
    } else {
      if (next.available.length === 0) next.available = dedupe([...preset.models, ...cfg.models])
      if (next.models.length === 0) next.models = dedupe(preset.models)
      if (!note) note = '该服务商没有返回模型列表，已使用预置建议模型，可手动添加模型名。'
      else note = `${note}（已使用预置建议模型；不提供模型列表接口的服务商可手动添加模型名）`
    }
    all[id] = next
    this.writeConfigs(all)
    return { models: next.models, available: next.available, live: live.length > 0, note }
  }

  async testProvider(id: string): Promise<TestResult> {
    const preset = getPreset(id)
    if (!preset) return { ok: false, message: `未知的 API 服务商：${id}`, latencyMs: 0 }
    const cfg = this.configs()[id]
    if (!cfg) return { ok: false, message: '还没有保存配置，先点「保存」', latencyMs: 0 }
    const startedAt = Date.now()
    const client = new ApiEndpointClient({ preset, baseUrl: cfg.baseUrl || preset.baseUrl, apiKey: this.decryptKey(cfg) })
    try {
      const list = await client.listModels(15_000)
      return { ok: true, message: `连接成功，服务商返回了 ${list.length} 个模型`, latencyMs: Date.now() - startedAt }
    } catch (e: unknown) {
      const m = e instanceof Error ? e.message : String(e)
      return { ok: false, message: `连接失败：${m}`, latencyMs: Date.now() - startedAt }
    }
  }

  describeActive(): { id: string; name: string } {
    const id = this.getSelectedId()
    try {
      const r = this.resolveModel(id)
      return { id, name: r.doubao ? `${r.name}（豆包账号）` : `${r.providerName} · ${r.name}` }
    } catch {
      return { id, name: '模型不可用（请检查配置）' }
    }
  }

  // ---------- LlmProvider 实现 ----------

  async listModels(): Promise<ModelInfo[]> {
    const out: ModelInfo[] = []
    for (const m of this.getDoubaoCache().models) {
      out.push({ id: m.id, name: m.name, note: m.tag ? `豆包账号 · ${m.tag}` : '豆包账号' })
    }
    for (const a of this.apiModelOptions()) {
      out.push({ id: a.id, name: `${a.providerName} · ${a.model}` })
    }
    if (out.length === 0) out.push({ id: DEFAULT_MODEL_ID, name: '自动（豆包账号）', note: '尚未读取豆包模型列表，使用豆包默认模型' })
    return out
  }

  async *chat(messages: ChatMessage[], opts: ChatOptions = {}, signal?: AbortSignal): AsyncGenerator<Chunk> {
    const resolved = this.resolveModel(opts.model)
    if (resolved.doubao) {
      const reasoning = this.getReasoning()
      yield* this.doubao.chat(
        messages,
        { ...opts, model: resolved.id, modelName: resolved.doubao.name, reasoning },
        signal
      )
      return
    }
    const api = resolved.api as NonNullable<ResolvedModel['api']>
    const client = new ApiEndpointClient({ preset: api.preset, baseUrl: api.baseUrl, apiKey: api.apiKey })
    yield* client.streamChat(messages, api.model, opts, signal)
  }
}