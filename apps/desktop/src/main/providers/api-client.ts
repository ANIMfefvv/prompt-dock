import type { ChatMessage, ChatOptions, Chunk } from '@promptdock/core'
import type { ProviderPreset } from './catalog'

/**
 * API 模型客户端：按服务商预设的协议（OpenAI 兼容 / Anthropic / Gemini）发请求并解析流式分片。
 * 只依赖 Node 22+ 的全局 fetch / ReadableStream / TextDecoder，不需要额外 SDK。
 */

export interface ApiEndpoint {
  preset: ProviderPreset
  baseUrl: string
  apiKey: string
}

const DEFAULT_TIMEOUT_MS = 120_000

function trimBase(u: string): string {
  return String(u || '').trim().replace(/\/+$/, '')
}

function joinUrl(base: string, path: string): string {
  const b = trimBase(base)
  const p = path.startsWith('/') ? path : '/' + path
  return b + p
}

/** Anthropic / Gemini 的地址允许用户填到 /v1 或根域名，这里统一拼出完整路径 */
function joinVersioned(base: string, versionPath: string): string {
  // versionPath 形如 '/v1/messages' 或 '/v1beta/models'
  const b = trimBase(base)
  const m = versionPath.match(/^(\/[^/]+)(\/.*)$/)
  if (!m) return joinUrl(b, versionPath)
  const [, ver, rest] = m
  if (b.endsWith(ver)) return b + rest
  return b + versionPath
}

async function readError(res: Response): Promise<string> {
  let text = ''
  try {
    text = await res.text()
  } catch {
    /* ignore */
  }
  try {
    const j = JSON.parse(text) as Record<string, unknown>
    const e = j.error as Record<string, unknown> | string | undefined
    const detail =
      (e && typeof e === 'object' && typeof e.message === 'string' && e.message) ||
      (Array.isArray(j.error) && j.error[0] && typeof (j.error[0] as Record<string, unknown>).message === 'string'
        ? String((j.error[0] as Record<string, unknown>).message)
        : '') ||
      (typeof j.message === 'string' ? j.message : '') ||
      (typeof j.detail === 'string' ? j.detail : '') ||
      (typeof j.msg === 'string' ? j.msg : '')
    if (detail) return detail.slice(0, 300)
  } catch {
    /* 不是 JSON */
  }
  return (text || res.statusText || '未知错误').replace(/\s+/g, ' ').slice(0, 300)
}

function authHeaders(ep: ApiEndpoint): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' }
  const key = ep.apiKey.trim()
  if (ep.preset.protocol === 'anthropic') {
    if (key) h['x-api-key'] = key
    h['anthropic-version'] = '2023-06-01'
  } else if (ep.preset.protocol === 'gemini') {
    /* key 走 query 参数 */
  } else if (ep.preset.authHeader === 'api-key') {
    if (key) h['api-key'] = key
  } else if (key) {
    h['Authorization'] = `Bearer ${key}`
  }
  return h
}

function mergeSignal(signal: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; done: () => void } {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(new Error('请求超时')), timeoutMs)
  const onAbort = (): void => ctl.abort(signal?.reason)
  if (signal) {
    if (signal.aborted) ctl.abort(signal.reason)
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  return {
    signal: ctl.signal,
    done: () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }
}

export class ApiEndpointClient {
  constructor(private readonly ep: ApiEndpoint) {}

  private get base(): string {
    return trimBase(this.ep.baseUrl || this.ep.preset.baseUrl)
  }

  async listModels(timeoutMs = 20_000): Promise<string[]> {
    const { signal, done } = mergeSignal(undefined, timeoutMs)
    try {
      if (this.ep.preset.protocol === 'anthropic') {
        const url = joinVersioned(this.base, '/v1/models?limit=100')
        const res = await fetch(url, { headers: authHeaders(this.ep), signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}：${await readError(res)}`)
        const j = (await res.json()) as { data?: { id?: string }[] }
        return (j.data ?? []).map((m) => String(m.id || '')).filter(Boolean)
      }
      if (this.ep.preset.protocol === 'gemini') {
        const key = this.ep.apiKey.trim()
        const url = joinVersioned(this.base, `/v1beta/models?pageSize=200${key ? `&key=${encodeURIComponent(key)}` : ''}`)
        const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}：${await readError(res)}`)
        const j = (await res.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] }
        return (j.models ?? [])
          .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
          .map((m) => String(m.name || '').replace(/^models\//, ''))
          .filter(Boolean)
      }
      // OpenAI 兼容
      const url = joinUrl(this.base, '/models')
      const res = await fetch(url, { headers: authHeaders(this.ep), signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}：${await readError(res)}`)
      const j = (await res.json()) as { data?: { id?: string }[]; models?: { id?: string; name?: string }[] }
      const list = j.data ?? j.models ?? []
      return list.map((m) => String((m as { id?: string; name?: string }).id || (m as { name?: string }).name || '')).filter(Boolean)
    } finally {
      done()
    }
  }

  /** 流式对话：产出 delta 分片，最后产出 done（含完整文本） */
  async *streamChat(
    messages: ChatMessage[],
    model: string,
    opts: ChatOptions = {},
    signal?: AbortSignal
  ): AsyncGenerator<Chunk> {
    const protocol = this.ep.preset.protocol
    const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
    const ms = mergeSignal(signal, timeoutMs)
    try {
      let url = ''
      let init: RequestInit
      if (protocol === 'anthropic') {
        const sys = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
        const rest = messages
          .filter((m) => m.role !== 'system')
          .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }))
        url = joinVersioned(this.base, '/v1/messages')
        init = {
          method: 'POST',
          headers: authHeaders(this.ep),
          signal: ms.signal,
          body: JSON.stringify({
            model,
            max_tokens: 4096,
            ...(sys ? { system: sys } : {}),
            messages: rest,
            stream: true
          })
        }
      } else if (protocol === 'gemini') {
        const sys = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
        const contents = messages
          .filter((m) => m.role !== 'system')
          .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }))
        const key = this.ep.apiKey.trim()
        const modelId = model.replace(/^models\//, '')
        url = joinVersioned(
          this.base,
          `/v1beta/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse${key ? `&key=${encodeURIComponent(key)}` : ''}`
        )
        init = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ms.signal,
          body: JSON.stringify({
            ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}),
            contents
          })
        }
      } else {
        url = joinUrl(this.base, '/chat/completions')
        init = {
          method: 'POST',
          headers: authHeaders(this.ep),
          signal: ms.signal,
          body: JSON.stringify({ model, messages, stream: true })
        }
      }

      yield { type: 'status', status: 'sending' }
      let res: Response
      try {
        res = await fetch(url, init)
      } catch (e: unknown) {
        if (ms.signal.aborted) throw e
        const m = e instanceof Error ? e.message : String(e)
        throw new Error(`无法连接到 ${this.ep.preset.name}：${m}`)
      }
      if (!res.ok) throw new Error(`${this.ep.preset.name} 返回错误 HTTP ${res.status}：${await readError(res)}`)
      yield { type: 'status', status: 'generating' }

      const ctype = res.headers.get('content-type') || ''
      let acc = ''
      if (!ctype.includes('text/event-stream') || !res.body) {
        // 有些兼容服务忽略 stream:true 直接返回整段 JSON
        const j = (await res.json()) as Record<string, unknown>
        const text = this.extractNonStream(protocol, j) || ''
        if (text) {
          acc = text
          yield { type: 'delta', text }
        }
        yield { type: 'done', text: acc }
        return
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
      let finished = false
      while (!finished) {
        const { value, done } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        // SSE 事件以空行分隔；按行处理 data: 行也兼容（部分服务单换行）
        let idx: number
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).replace(/\r$/, '')
          buf = buf.slice(idx + 1)
          const body = this.parseSseLine(protocol, line)
          if (body === null) continue
          if (body === '[DONE]') {
            finished = true
            break
          }
          let j: Record<string, unknown>
          try {
            j = JSON.parse(body) as Record<string, unknown>
          } catch {
            continue
          }
          if (protocol === 'anthropic') {
            const t = j.type
            if (t === 'content_block_delta') {
              const delta = j.delta as { text?: string } | undefined
              if (delta?.text) {
                acc += delta.text
                yield { type: 'delta', text: delta.text }
              }
            } else if (t === 'error') {
              const err = j.error as { message?: string } | undefined
              throw new Error(`${this.ep.preset.name} 流式错误：${err?.message || '未知错误'}`)
            } else if (t === 'message_stop') {
              finished = true
            }
          } else if (protocol === 'gemini') {
            const cands = j.candidates as { content?: { parts?: { text?: string }[] } }[] | undefined
            let piece = ''
            for (const c of cands ?? []) for (const p of c.content?.parts ?? []) if (p.text) piece += p.text
            if (piece) {
              acc += piece
              yield { type: 'delta', text: piece }
            }
            if (j.error) {
              const err = j.error as { message?: string }
              throw new Error(`${this.ep.preset.name} 流式错误：${err.message || '未知错误'}`)
            }
          } else {
            if (j.error) {
              const err = j.error as { message?: string } | string
              throw new Error(`${this.ep.preset.name} 流式错误：${typeof err === 'string' ? err : err?.message || '未知错误'}`)
            }
            const choices = j.choices as { delta?: { content?: string | null }; message?: { content?: string } }[] | undefined
            const piece = choices?.[0]?.delta?.content ?? choices?.[0]?.message?.content ?? ''
            if (piece) {
              acc += piece
              yield { type: 'delta', text: piece }
            }
          }
        }
      }
      yield { type: 'done', text: acc }
    } finally {
      ms.done()
    }
  }

  private parseSseLine(protocol: 'openai' | 'anthropic' | 'gemini', line: string): string | null {
    if (protocol === 'anthropic') {
      // Anthropic 有 event: 行与 data: 行；只取 data:
      if (!line.startsWith('data:')) return null
      const body = line.slice(5).trim()
      return body || null
    }
    if (line.startsWith('data:')) {
      const body = line.slice(5).trim()
      return body || null
    }
    return null
  }

  private extractNonStream(protocol: 'openai' | 'anthropic' | 'gemini', j: Record<string, unknown>): string {
    try {
      if (protocol === 'anthropic') {
        const content = j.content as { text?: string }[] | undefined
        return (content ?? []).map((c) => c.text || '').join('')
      }
      if (protocol === 'gemini') {
        const cands = j.candidates as { content?: { parts?: { text?: string }[] } }[] | undefined
        let out = ''
        for (const c of cands ?? []) for (const p of c.content?.parts ?? []) out += p.text || ''
        return out
      }
      const choices = j.choices as { message?: { content?: string } }[] | undefined
      return choices?.[0]?.message?.content ?? ''
    } catch {
      return ''
    }
  }
}