import type { ChatMessage, ChatOptions, Chunk, LlmProvider, ModelInfo, ProviderCapabilities } from '@promptdock/core'
import { flattenMessages } from '@promptdock/core'
import type { DoubaoWebDriver } from '../doubao/driver'

const DEFAULT_TIMEOUT_MS = 180_000

/**
 * doubao-web provider：把豆包网页驱动包装成统一的 LlmProvider。
 * 特性：零 API Key（用豆包登录态）、流式、深度思考/联网开关（豆包页面支持时生效）。
 */
export class DoubaoWebProvider implements LlmProvider {
  readonly id = 'doubao-web'
  readonly name = '豆包账号（内嵌豆包网页 · 登录态 · 消耗账号额度）'
  readonly capabilities: ProviderCapabilities = {
    text: true,
    stream: true,
    deepThink: true,
    webSearch: true,
    vision: false,
    imageGen: false,
    videoGen: false
  }

  constructor(private readonly driver: DoubaoWebDriver) {}

  async listModels(): Promise<ModelInfo[]> {
    return [{ id: 'doubao-web-default', name: '豆包（网页默认）', note: '跟随 doubao.com 当前默认模型' }]
  }

  async *chat(messages: ChatMessage[], opts: ChatOptions = {}, signal?: AbortSignal): AsyncGenerator<Chunk> {
    const flat = flattenMessages(messages)
    const ac = new AbortController()
    const onOuterAbort = (): void => ac.abort()
    if (signal) {
      if (signal.aborted) ac.abort()
      else signal.addEventListener('abort', onOuterAbort, { once: true })
    }

    const buffer: Chunk[] = []
    let wake: (() => void) | null = null
    let finished = false
    let failure: unknown = null
    let finalText: string | null = null
    let emitted = ''
    const push = (c: Chunk): void => {
      buffer.push(c)
      const w = wake
      wake = null
      w?.()
    }

    // 统一模型 id：doubao:<key> → 工作模式模型菜单里的 data-selector-key（无 key 的项是 ~名称）
    // 「~自动」= 默认的 自动（小额免费）：不切工作模式、不点模型菜单，行为和 v0.3.0 完全一致（页面当前是什么就用什么）。
    const rawKey = typeof opts.model === 'string' && opts.model.startsWith('doubao:') ? opts.model.slice('doubao:'.length) : undefined
    const modelKey = rawKey && rawKey !== '~自动' ? rawKey : undefined

    this.driver.setActiveAbort(() => ac.abort())
    const task = this.driver
      .send(flat, {
        newChat: opts.newChat ?? true,
        deepThink: opts.deepThink,
        webSearch: opts.webSearch,
        timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        signal: ac.signal,
        modelKey,
        modelName: opts.modelName,
        reasoning: opts.reasoning,
        onStatus: (s) => push({ type: 'status', status: s }),
        onUpdate: (full) => {
          if (full.startsWith(emitted)) {
            const d = full.slice(emitted.length)
            if (d.length > 0) {
              emitted = full
              push({ type: 'delta', text: d })
            }
          }
        }
      })
      .then(
        (text) => {
          finalText = text
        },
        (e: unknown) => {
          failure = e
        }
      )
      .finally(() => {
        finished = true
        const w = wake
        wake = null
        w?.()
      })

    try {
      while (true) {
        while (buffer.length > 0) {
          const c = buffer.shift() as Chunk
          yield c
        }
        if (finished) break
        await new Promise<void>((resolve) => {
          wake = resolve
        })
      }
      await task
      if (failure) throw failure
      yield { type: 'done', text: finalText ?? emitted }
    } finally {
      signal?.removeEventListener('abort', onOuterAbort)
      this.driver.setActiveAbort(null)
    }
  }
}