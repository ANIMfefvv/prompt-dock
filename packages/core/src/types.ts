/**
 * PromptDock 核心类型：统一模型接口 / 优化请求 / 流式分片。
 */

export type Role = 'system' | 'user' | 'assistant'

export interface ChatMessage {
  role: Role
  content: string
}

export interface ModelInfo {
  id: string
  name: string
  /** 简短说明，如“豆包网页默认模型（登录态）” */
  note?: string
}

export interface ProviderCapabilities {
  text: boolean
  stream: boolean
  deepThink?: boolean
  webSearch?: boolean
  vision?: boolean
  imageGen?: boolean
  videoGen?: boolean
}

export type ReasoningLevel = 'auto' | 'low' | 'medium' | 'high'

export interface ChatOptions {
  /** 开启豆包“深度思考”（若页面支持） */
  deepThink?: boolean
  /** 开启豆包“联网搜索”（若页面支持） */
  webSearch?: boolean
  /** 发送前新建对话（默认 true；false = 复用当前会话） */
  newChat?: boolean
  /** 单次超时（毫秒），默认 180000 */
  timeoutMs?: number
  /** 统一模型 id（doubao:<key> 或 api:<providerId>:<modelId>；不传 = 当前选中的模型） */
  model?: string
  /** 模型显示名（仅作提示，例如记录历史 / 豆包切换后校验） */
  modelName?: string
  /** 豆包账号模型的推理强度（auto 表示跟随豆包页面默认） */
  reasoning?: ReasoningLevel
}

export type Chunk =
  | { type: 'status'; status: 'new-chat' | 'sending' | 'generating' }
  | { type: 'delta'; text: string }
  /** done.text 为最终完整文本（用于校对增量的最终结果） */
  | { type: 'done'; text?: string }
  | { type: 'error'; message: string }

export interface LlmProvider {
  readonly id: string
  readonly name: string
  readonly capabilities: ProviderCapabilities
  listModels(): Promise<ModelInfo[]>
  chat(messages: ChatMessage[], opts?: ChatOptions, signal?: AbortSignal): AsyncIterable<Chunk>
}

export type OptimizeMode = 'basic-system' | 'basic-user'

export interface OptimizeModeInfo {
  id: OptimizeMode
  label: string
  description: string
}

export const OPTIMIZE_MODES: OptimizeModeInfo[] = [
  {
    id: 'basic-user',
    label: '优化用户提示词',
    description: '把你准备发给 AI 的一段话，改写成更清晰、具体、可直接使用的提示词'
  },
  {
    id: 'basic-system',
    label: '优化系统提示词',
    description: '把你给 AI 的角色设定，改写成更完整、可执行、边界清晰的系统提示词'
  }
]

export interface OptimizeInput {
  /** 被优化的原文 */
  text: string
  mode: OptimizeMode
  deepThink?: boolean
  webSearch?: boolean
  newChat?: boolean
}

export interface IterateInput {
  /** 上一版结果 */
  previous: string
  /** 用户修改意见 */
  feedback: string
  mode: OptimizeMode
}