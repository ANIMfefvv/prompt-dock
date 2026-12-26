import { BrowserWindow, WebContentsView, session, shell, type Rectangle } from 'electron'
import { loadSelectors, type SelectorConfig } from './selectors'
import {
  buildFillScript,
  buildNewChatScript,
  buildProbeScript,
  buildReadScript,
  buildSendScript,
  buildStopScript,
  buildToggleScript,
  type ProbeResult
} from './page-script'

const CHAT_URL = 'https://www.doubao.com/chat/'
const PARTITION = 'persist:doubao'
const LOGIN_COOKIE_NAMES = ['sessionid', 'sessionid_ss', 'sid_tt', 'uid_tt', 'uid_tt_ss', 'passport_assist_user']

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export function isAbortError(e: unknown): boolean {
  return e instanceof Error && e.name === 'AbortError'
}

export interface DoubaoStatus {
  viewCreated: boolean
  loaded: boolean
  url: string
  title: string
  loggedIn: boolean
  /** 判定依据：页面出现输入框 / 存在登录 cookie / 页面出现登录按钮 / 无法判断 */
  loginBy: 'input' | 'cookie' | 'login-button' | 'unknown'
  visible: boolean
  loadError: string | null
  probe: ProbeResult | null
  selectorsVersion: number
  selectorsSource: 'user' | 'default'
}

export interface SelfCheckItem {
  name: string
  ok: boolean
  via: string | null
  note: string
}

export interface SendOptions {
  newChat: boolean
  deepThink?: boolean
  webSearch?: boolean
  timeoutMs: number
  signal: AbortSignal
  onUpdate?: (fullText: string) => void
  onStatus?: (status: 'new-chat' | 'sending' | 'generating') => void
}

/**
 * 豆包网页驱动：用一个独立的 WebContentsView 承载 doubao.com（持久化分区 persist:doubao）。
 * 安全边界：远程页面不挂 preload、sandbox、contextIsolation、无 Node；驱动只通过 executeJavaScript 读写 DOM。
 * 调用串行化（单账号默认同时只跑 1 个请求）。
 */
export class DoubaoWebDriver {
  private view: WebContentsView | null = null
  private visible = false
  private lastLoadError: string | null = null
  private chain: Promise<unknown> = Promise.resolve()
  private activeAbort: (() => void) | null = null

  constructor(private readonly getWindow: () => BrowserWindow | null) {}

  // ---------- 视图生命周期 ----------

  private ensureView(): WebContentsView {
    if (this.view) return this.view
    const view = new WebContentsView({
      webPreferences: {
        partition: PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        spellcheck: false
      }
    })
    view.setBackgroundColor('#0f1115')
    // 注意：绝不能设成 0×0——那会让页面布局高度为 0，DOM 元素“不可见”，隐藏态驱动就找不到输入框了。
    // 这里给一个正常桌面尺寸，再用 setVisible(false) 隐藏（不遮挡工作台）。
    view.setBounds({ x: 0, y: 0, width: 1000, height: 700 })
    try {
      view.setVisible(false)
    } catch {
      /* ignore */
    }

    const wc = view.webContents
    wc.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://')) void shell.openExternal(url)
      return { action: 'deny' }
    })
    wc.on('will-navigate', (event, url) => {
      try {
        const host = new URL(url).hostname
        const allowed = host === 'doubao.com' || host.endsWith('.doubao.com')
        if (!allowed) {
          event.preventDefault()
          if (url.startsWith('https://')) void shell.openExternal(url)
        }
      } catch {
        event.preventDefault()
      }
    })
    wc.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (isMainFrame && errorCode !== -3) {
        this.lastLoadError = `${errorDescription} (${errorCode}) @ ${validatedURL}`
      }
    })
    wc.on('did-finish-load', () => {
      this.lastLoadError = null
    })

    this.view = view
    return view
  }

  private selectors(): SelectorConfig {
    return loadSelectors().config
  }

  private attachIfNeeded(): void {
    const win = this.getWindow()
    const view = this.ensureView()
    if (!win) return
    const children = win.contentView.children
    if (!children.includes(view)) win.contentView.addChildView(view)
  }

  private sane(b: Rectangle): Rectangle {
    return {
      x: Math.max(0, Math.round(b.x)),
      y: Math.max(0, Math.round(b.y)),
      width: Math.max(200, Math.round(b.width)),
      height: Math.max(150, Math.round(b.height))
    }
  }

  show(bounds: Rectangle): void {
    const win = this.getWindow()
    if (!win) return
    this.attachIfNeeded()
    const view = this.ensureView()
    this.visible = true
    view.setBounds(this.sane(bounds))
    try {
      view.setVisible(true)
    } catch {
      /* ignore */
    }
    if (!view.webContents.getURL()) {
      void view.webContents.loadURL(CHAT_URL).catch((e: unknown) => {
        this.lastLoadError = String(e)
      })
    }
  }

  hide(): void {
    this.visible = false
    if (!this.view) return
    try {
      this.view.setVisible(false)
    } catch {
      /* ignore */
    }
    // 保持非零尺寸：隐藏后页面仍要能被驱动（见 ensureView 的注释）
  }

  setBounds(bounds: Rectangle): void {
    if (this.view && this.visible) this.view.setBounds(bounds)
  }

  get isVisible(): boolean {
    return this.visible
  }

  /** 清空豆包分区（退出登录/换账号时用） */
  async clearSession(): Promise<void> {
    const ses = session.fromPartition(PARTITION)
    await ses.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage'] })
    if (this.view) await this.view.webContents.loadURL(CHAT_URL).catch(() => undefined)
  }

  async reload(): Promise<void> {
    const view = this.ensureView()
    await view.webContents.loadURL(CHAT_URL).catch((e: unknown) => {
      this.lastLoadError = String(e)
    })
  }

  dispose(): void {
    this.activeAbort?.()
    if (this.view) {
      const win = this.getWindow()
      try {
        win?.contentView.removeChildView(this.view)
      } catch {
        /* ignore */
      }
      try {
        this.view.webContents.close()
      } catch {
        /* ignore */
      }
      this.view = null
    }
  }

  // ---------- 页面探测 ----------

  private async exec<T>(script: string): Promise<T | null> {
    const view = this.view
    if (!view) return null
    if (view.webContents.isDestroyed()) return null
    try {
      const r: unknown = await view.webContents.executeJavaScript(script, true)
      return (r ?? null) as T | null
    } catch {
      return null
    }
  }

  private async probe(): Promise<ProbeResult | null> {
    if (!this.view) return null
    return await this.exec<ProbeResult>(buildProbeScript(this.selectors()))
  }

  async hasLoginCookie(): Promise<boolean> {
    try {
      const cookies = await session.fromPartition(PARTITION).cookies.get({ domain: 'doubao.com' })
      return cookies.some((c) => LOGIN_COOKIE_NAMES.includes(c.name) && c.value.length > 0)
    } catch {
      return false
    }
  }

  async status(): Promise<DoubaoStatus> {
    const { config, source } = loadSelectors()
    const view = this.view
    const loaded = !!view && !view.webContents.isDestroyed() && !!view.webContents.getURL()
    const probe = loaded ? await this.probe() : null
    const cookie = await this.hasLoginCookie()
    let loginBy: DoubaoStatus['loginBy'] = 'unknown'
    let loggedIn = false
    if (probe?.login.found) {
      // 页面出现“登录”入口 → 游客态（豆包网页游客也能有限对话，仍允许使用）
      loggedIn = false
      loginBy = 'login-button'
    } else if (probe?.input.found) {
      loggedIn = true
      loginBy = 'input'
    } else if (cookie) {
      loggedIn = true
      loginBy = 'cookie'
    }
    return {
      viewCreated: !!view,
      loaded,
      url: view && !view.webContents.isDestroyed() ? view.webContents.getURL() : '',
      title: probe?.title ?? '',
      loggedIn,
      loginBy,
      visible: this.visible,
      loadError: this.lastLoadError,
      probe,
      selectorsVersion: config.version,
      selectorsSource: source
    }
  }

  async selfCheck(): Promise<SelfCheckItem[]> {
    const sel = this.selectors()
    const p = await this.probe()
    const want: { name: string; key: keyof ProbeResult; required: boolean; note: string }[] = [
      { name: '输入框', key: 'input', required: true, note: '填提示词的地方（必需，tiptap 可编辑区）' },
      { name: '发送按钮', key: 'send', required: true, note: '静态页面查不到是正常的：它只在输入框有字时才出现（[data-testid="chat_input_send_button"]）' },
      { name: '回复区', key: 'reply', required: true, note: '抓取豆包回复（[data-testid="receive_message"]，已剔除其中的推荐追问）' },
      { name: '停止按钮', key: 'stop', required: false, note: '只在生成中出现（[data-testid="chat_input_local_break_button"]）；找不到时退化为靠文本稳定判断' },
      { name: '新对话按钮', key: 'newChat', required: false, note: '找不到时退化为直接重新打开 /chat/' },
      { name: '登录按钮', key: 'login', required: false, note: '出现即说明是游客态（游客也能对话，登录后更稳）' }
    ]
    const items: SelfCheckItem[] = []
    if (!p) {
      return [
        {
          name: '页面',
          ok: false,
          via: null,
          note: this.lastLoadError ? `页面未加载成功：${this.lastLoadError}` : '豆包页面尚未打开（点“打开豆包登录窗口”后重试）'
        }
      ]
    }
    const hasMessageList = (await this.exec<boolean>(`!!document.querySelector('[data-testid="message-list"]')`)) === true
    for (const w of want) {
      if (w.key === 'reply') {
        const ok = p.reply.count > 0 || hasMessageList
        items.push({
          name: w.name,
          ok,
          via: p.reply.via ?? (ok ? 'css:[data-testid="message-list"]' : null),
          note: ok ? w.note : '当前还是空白页，还没有对话消息；回复区（[data-testid="receive_message"]）要等发过一条消息后才出现'
        })
      } else {
        const v = p[w.key] as { found: boolean; via: string | null }
        items.push({ name: w.name, ok: v.found, via: v.via, note: w.note })
      }
    }
    // 深度思考/联网属于可选开关，不参与 ok 总数，只做展示
    items.push({
      name: '（可选）深度思考开关',
      ok: (await this.exec<{ ok: boolean; via?: string }>(buildToggleScript(sel, 'deepThink', false)))?.ok ?? false,
      via: null,
      note: '若找不到，本版不会自动切换，按豆包页面当前默认状态'
    })
    items.push({
      name: '（可选）联网搜索开关',
      ok: (await this.exec<{ ok: boolean; via?: string }>(buildToggleScript(sel, 'webSearch', false)))?.ok ?? false,
      via: null,
      note: '同上'
    })
    return items
  }

  // ---------- 生成流程 ----------

  private assertAlive(signal: AbortSignal): void {
    if (signal.aborted) {
      const err = new Error('已取消')
      err.name = 'AbortError'
      throw err
    }
  }

  private async waitForInput(timeoutMs: number): Promise<ProbeResult | null> {
    const until = Date.now() + timeoutMs
    while (Date.now() < until) {
      const p = await this.probe()
      if (p?.input.found) return p
      await sleep(500)
    }
    return await this.probe()
  }

  private async clickStop(): Promise<void> {
    await this.exec(buildStopScript(this.selectors()))
  }

  /** 串行队列：同一时间只跑一个对话请求 */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.chain.then(task, task)
    this.chain = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  send(text: string, opts: SendOptions): Promise<string> {
    return this.enqueue(async () => {
      const { signal } = opts
      const sel = this.selectors()
      this.assertAlive(signal)

      // 1) 确保页面已加载（隐藏态不挂到窗口上也能自己布局，尺寸 1000×700）
      const view = this.ensureView()
      if (!view.webContents.getURL()) {
        await view.webContents.loadURL(CHAT_URL).catch((e: unknown) => {
          this.lastLoadError = String(e)
        })
      }
      this.assertAlive(signal)

      // 2) 等输入框出现
      let p = await this.waitForInput(25000)
      if (!p?.input.found) {
        const st = await this.status()
        if (st.loginBy === 'login-button') {
          throw new Error(
            '找不到豆包输入框：页面处于未登录状态或豆包网页改版了。请打开「豆包连接」查看页面，或在设置 → 运行驱动自检。'
          )
        }
        throw new Error(
          this.lastLoadError
            ? `豆包页面加载失败：${this.lastLoadError}`
            : '找不到豆包输入框：可能网页改版了。可在「设置 → 运行驱动自检」查看哪一项失配，并编辑 selectors.json。'
        )
      }

      // 3) 新建对话
      if (opts.newChat) {
        opts.onStatus?.('new-chat')
        const r = await this.exec<{ ok: boolean }>(buildNewChatScript(sel))
        if (r?.ok) {
          await sleep(900)
          p = await this.waitForInput(8000)
        } else {
          await view.webContents.loadURL(CHAT_URL).catch(() => undefined)
          p = await this.waitForInput(20000)
        }
        if (!p?.input.found) throw new Error('新建对话后找不到输入框（豆包网页可能改版）')
        this.assertAlive(signal)
      }

      // 4) 可选能力开关（深度思考 / 联网搜索）—— 尽力而为，找不到不影响主流程
      for (const [key, desired] of [
        ['deepThink', opts.deepThink],
        ['webSearch', opts.webSearch]
      ] as const) {
        if (desired === undefined) continue
        await this.exec(buildToggleScript(sel, key, desired))
      }

      // 5) 填入并发送
      opts.onStatus?.('sending')
      const filled = await this.exec<{ ok: boolean; reason?: string; via?: string }>(buildFillScript(sel, text))
      if (!filled?.ok) {
        throw new Error(`无法把内容填入豆包输入框（${filled?.reason ?? 'unknown'}${filled?.via ? ' @ ' + filled.via : ''}）`)
      }
      await sleep(250)

      // 发送前的“基线回复”（复用会话时避免把上一轮回复当成这次结果）
      const baseline = await this.exec<{ text: string }>(buildReadScript(sel, text))
      const baselineText = (baseline?.text ?? '').trim()

      const sent = await this.exec<{ ok: boolean; reason?: string }>(buildSendScript(sel))
      if (!sent?.ok) throw new Error(`点击发送失败（${sent?.reason ?? 'unknown'}）`)
      this.assertAlive(signal)

      // 6) 轮询抓取回复
      opts.onStatus?.('generating')
      const startedAt = Date.now()
      let lastText = ''
      let stableCount = 0
      const onAbort = (): void => {
        void this.clickStop()
      }
      signal.addEventListener('abort', onAbort, { once: true })
      try {
        while (true) {
          if (signal.aborted) {
            await this.clickStop()
            const err = new Error('已取消')
            err.name = 'AbortError'
            throw err
          }
          if (Date.now() - startedAt > opts.timeoutMs) {
            await this.clickStop()
            throw new Error(`等待豆包回复超时（${Math.round(opts.timeoutMs / 1000)} 秒）`)
          }
          await sleep(400)
          const r = await this.exec<{ text: string; generating: boolean; via: string | null }>(buildReadScript(sel, text))
          if (!r) continue
          const cur = (r.text || '').trim()
          const isNew = cur.length > 0 && cur !== baselineText
          if (!isNew) continue
          if (cur !== lastText) {
            lastText = cur
            stableCount = 0
            opts.onUpdate?.(cur)
          } else {
            stableCount += 1
          }
          if (!r.generating && stableCount >= 2) {
            return lastText
          }
        }
      } finally {
        signal.removeEventListener('abort', onAbort)
      }
    })
  }

  async cancelActive(): Promise<void> {
    this.activeAbort?.()
    await this.clickStop()
  }

  /** 供上层登记当前请求的取消函数 */
  setActiveAbort(fn: (() => void) | null): void {
    this.activeAbort = fn
  }
}