import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { LlmProvider } from '@promptdock/core'
import type { AppDb, AuditRow, WriteSnapshot } from '../db'
import type { OptimizeService } from '../optimize-service'
import {
  newMcpToken,
  newToolRuntime,
  registerResourcesAndPrompts,
  registerTools,
  toolsCount,
  type DoubaoStatusLite
} from './tools'

export interface McpStatus {
  enabled: boolean
  running: boolean
  port: number
  url: string
  token: string
  since: number | null
  error: string | null
  toolCount: number
}

export interface RollbackResult {
  ok: boolean
  message: string
}

const DEFAULT_PORT = 18765
const MAX_BODY_BYTES = 2 * 1024 * 1024

function jsonRpcError(res: ServerResponse, httpStatus: number, message: string, code = -32000): void {
  const body = JSON.stringify({ jsonrpc: '2.0', error: { code, message }, id: null })
  res.writeHead(httpStatus, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) })
  res.end(body)
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (c: Buffer) => {
      total += c.length
      if (total > MAX_BODY_BYTES) {
        reject(new Error('请求体过大（上限 2MB）'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/**
 * 本地 MCP 服务（豆包 / 任意 MCP 客户端 → PromptDock）：
 * - 只监听 127.0.0.1，路径 /mcp，Streamable HTTP（无状态：每个请求新建 server + transport）
 * - 必须带 Authorization: Bearer <64 位随机令牌>；Host 只接受本机
 * - 每个工具调用都写 mcp_audit 审计日志；写操作带快照，可在设置页一键回滚
 */
export class McpService {
  private httpServer: Server | null = null
  private runningPort = 0
  private since: number | null = null
  private lastError: string | null = null
  private starting: Promise<McpStatus> | null = null

  constructor(
    private readonly db: AppDb,
    private readonly optimize: OptimizeService,
    private readonly provider: LlmProvider,
    private readonly appInfo: { name: string; version: string; dataDir: string },
    private readonly doubaoStatus: () => Promise<DoubaoStatusLite>
  ) {}

  // ---------- 配置存取 ----------

  getPort(): number {
    const p = Number(this.db.getSetting<number>('mcp.port', DEFAULT_PORT))
    return Number.isInteger(p) && p >= 1024 && p <= 65535 ? p : DEFAULT_PORT
  }

  isEnabled(): boolean {
    return this.db.getSetting<boolean>('mcp.enabled', true) !== false
  }

  getToken(): string {
    let t = this.db.getSetting<string>('mcp.token', '')
    if (!t || t.length < 32) {
      t = newMcpToken()
      this.db.setSetting('mcp.token', t)
    }
    return t
  }

  regenerateToken(): string {
    const t = newMcpToken()
    this.db.setSetting('mcp.token', t)
    return t
  }

  status(): McpStatus {
    const port = this.runningPort || this.getPort()
    return {
      enabled: this.isEnabled(),
      running: !!this.httpServer,
      port,
      url: `http://127.0.0.1:${port}/mcp`,
      token: this.getToken(),
      since: this.since,
      error: this.lastError,
      toolCount: toolsCount
    }
  }

  // ---------- 启停 ----------

  async start(): Promise<McpStatus> {
    if (this.httpServer) return this.status()
    if (this.starting) return this.starting
    this.starting = this.doStart().finally(() => {
      this.starting = null
    })
    return this.starting
  }

  private async doStart(): Promise<McpStatus> {
    const port = this.getPort()
    this.lastError = null
    const httpServer = createServer((req, res) => {
      void this.handleRequest(req, res).catch((e: unknown) => {
        const message = e instanceof Error ? e.message : String(e)
        if (!res.headersSent) jsonRpcError(res, 500, `PromptDock MCP 内部错误：${message}`, -32603)
        else res.end()
      })
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (err: Error): void => {
          httpServer.removeListener('listening', onListening)
          reject(err)
        }
        const onListening = (): void => {
          httpServer.removeListener('error', onError)
          resolve()
        }
        httpServer.once('error', onError)
        httpServer.once('listening', onListening)
        httpServer.listen(port, '127.0.0.1')
      })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      this.lastError = `MCP 服务启动失败（端口 ${port}）：${message}`
      try {
        httpServer.close()
      } catch {
        /* ignore */
      }
      return this.status()
    }
    this.httpServer = httpServer
    this.runningPort = port
    this.since = Date.now()
    return this.status()
  }

  async stop(): Promise<void> {
    const s = this.httpServer
    this.httpServer = null
    this.runningPort = 0
    this.since = null
    if (!s) return
    await new Promise<void>((resolve) => {
      s.close(() => resolve())
      s.closeAllConnections?.()
    })
  }

  async restart(): Promise<McpStatus> {
    await this.stop()
    return this.start()
  }

  async setEnabled(enabled: boolean): Promise<McpStatus> {
    this.db.setSetting('mcp.enabled', enabled)
    if (enabled) return this.start()
    await this.stop()
    return this.status()
  }

  async setPort(port: number): Promise<McpStatus> {
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      throw new Error('端口必须是 1024–65535 之间的整数')
    }
    this.db.setSetting('mcp.port', port)
    if (this.httpServer) return this.restart()
    return this.status()
  }

  // ---------- 请求处理 ----------

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const port = this.runningPort || this.getPort()

    // Host 头只允许本机（防 DNS rebinding）
    const host = String(req.headers.host ?? '').toLowerCase()
    const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`])
    if (!allowedHosts.has(host)) {
      jsonRpcError(res, 403, 'Forbidden: Host 只允许 127.0.0.1 / localhost 的本机地址')
      return
    }

    // Bearer 令牌校验（恒定时间比较）
    const auth = String(req.headers.authorization ?? '')
    const expected = `Bearer ${this.getToken()}`
    if (!timingSafeEqual(auth, expected)) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="PromptDock MCP"')
      jsonRpcError(res, 401, 'Unauthorized: 需要在 Authorization 头里带 Bearer <PromptDock 设置页里的令牌>')
      return
    }

    let pathname = '/'
    try {
      pathname = new URL(req.url ?? '/', `http://127.0.0.1:${port}`).pathname
    } catch {
      /* ignore */
    }
    if (pathname !== '/mcp') {
      jsonRpcError(res, 404, 'Not Found: MCP 端点是 /mcp')
      return
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST')
      jsonRpcError(res, 405, 'Method Not Allowed: 本服务是无状态 Streamable HTTP，请用 POST 发送 JSON-RPC')
      return
    }

    let parsedBody: unknown
    try {
      const raw = await readBody(req)
      parsedBody = raw ? JSON.parse(raw) : undefined
    } catch (e) {
      jsonRpcError(res, 400, `Bad Request: 请求体不是合法 JSON（${e instanceof Error ? e.message : String(e)}）`, -32700)
      return
    }

    // 无状态模式：每个请求一份新的 McpServer + transport
    const mcp = new McpServer({ name: 'PromptDock', version: this.appInfo.version })
    const rt = newToolRuntime({
      db: this.db,
      optimize: this.optimize,
      provider: this.provider,
      appInfo: this.appInfo,
      doubaoStatus: this.doubaoStatus,
      mcpInfo: () => ({ running: !!this.httpServer, port: this.runningPort || this.getPort(), url: this.status().url, since: this.since })
    })
    registerTools(mcp, rt)
    registerResourcesAndPrompts(mcp, rt)
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    res.on('close', () => {
      void transport.close().catch(() => {})
      void mcp.close().catch(() => {})
    })
    await mcp.connect(transport)
    await transport.handleRequest(req, res, parsedBody)
  }

  // ---------- 审计 / 回滚 ----------

  listAudit(limit = 50, offset = 0): AuditRow[] {
    return this.db.listAudit(limit, offset)
  }

  clearAudit(): void {
    this.db.clearAudit()
  }

  rollback(auditId: string): RollbackResult {
    const a = this.db.getAuditFull(auditId)
    if (!a) return { ok: false, message: '审计记录不存在' }
    if (a.rolledBack) return { ok: false, message: '这条操作已经回滚过了' }
    if (!a.snapshot) return { ok: false, message: '这条调用没有写操作快照（只读工具无需回滚）' }
    let snap: WriteSnapshot
    try {
      snap = JSON.parse(a.snapshot) as WriteSnapshot
    } catch {
      return { ok: false, message: '快照损坏，无法回滚' }
    }
    try {
      this.db.applySnapshot(snap)
      this.db.markAuditRolledBack(auditId)
      return { ok: true, message: `已回滚：${a.tool}（${a.id.slice(0, 8)}）` }
    } catch (e) {
      return { ok: false, message: `回滚失败：${e instanceof Error ? e.message : String(e)}` }
    }
  }
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}