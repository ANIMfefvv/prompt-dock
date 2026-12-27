import { BrowserWindow, WebContentsView, session, shell, type Rectangle } from 'electron'
import { loadSelectors, type SelectorConfig } from './selectors'
import {
  buildDeleteConversationScript,
  buildFillScript,
  buildLoginWallScript,
  buildMenuStateScript,
  buildMenuItemPointScript,
  buildNewChatScript,
  buildProbeScript,
  buildReadScript,
  buildSendScript,
  buildStopScript,
  buildToggleScript,
  buildUiStateScript,
  type DoubaoMenuState,
  type DoubaoSubItem,
  type DoubaoUiState,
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
  /** 最近一次「用完自动删豆包会话」的结果（没删过为 null） */
  lastAutoDelete: { id: string; ok: boolean; at: number; desc: string | null } | null
}

export interface SelfCheckItem {
  name: string
  ok: boolean
  via: string | null
  note: string
}

export interface DoubaoModelInfo {
  /** 统一模型 id：doubao:<key>（豆包页面无 data-selector-key 的项为 doubao:~名称） */
  id: string
  key: string
  name: string
  /** 倍率 / 活动标签，例如 “限时优惠 0.01x”“小额免费” */
  tag: string | null
  order: number
}

export type DoubaoReasoningLevel = 'auto' | 'low' | 'medium' | 'high'

const REASONING_LABEL: Record<DoubaoReasoningLevel, string> = { auto: '自动', low: '低', medium: '中', high: '高' }

export interface SendOptions {
  newChat: boolean
  deepThink?: boolean
  webSearch?: boolean
  timeoutMs: number
  signal: AbortSignal
  onUpdate?: (fullText: string) => void
  onStatus?: (status: 'new-chat' | 'sending' | 'generating') => void
  /** 豆包账号模型（工作模式菜单项 key，如 seed-lite-7b / ~自动）；不传 = 不切模型（沿用页面当前模式） */
  modelKey?: string
  /** 目标模型名（用于切换后校验按钮文字，如 “豆包 2.1 Lite”） */
  modelName?: string
  /** 推理强度（auto = 不动页面默认） */
  reasoning?: DoubaoReasoningLevel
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
  private lastAutoDelete: DoubaoStatus['lastAutoDelete'] = null
  /** 删除失败、待下次任务结束时补删的豆包会话 id（仅内存，重启清空） */
  private readonly pendingCleanup = new Set<string>()

  constructor(
    private readonly getWindow: () => BrowserWindow | null,
    private readonly opts: { autoDeleteConversation?: () => boolean } = {}
  ) {}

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
    view.setBackgroundColor('#ffffff')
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
      selectorsSource: source,
      lastAutoDelete: this.lastAutoDelete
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

  // ---------- 工作模式模型菜单（v0.3.1） ----------

  private wc(): Electron.WebContents | null {
    const view = this.view
    if (!view || view.webContents.isDestroyed()) return null
    return view.webContents
  }

  /** 通过 Electron 的 DevTools 协议给内嵌豆包页发真实输入事件（页面隐藏 / 未显示时也生效） */
  private ensureAttached(wc: Electron.WebContents): boolean {
    try {
      if (!wc.debugger.isAttached()) wc.debugger.attach('1.3')
      return true
    } catch {
      return false
    }
  }

  /** 发一次真实鼠标左键点击：优先 CDP Input（对隐藏的 WebContentsView 也有效），失败退回 sendInputEvent */
  private async mouseClick(x: number, y: number): Promise<void> {
    const wc = this.wc()
    if (!wc) return
    const px = Math.max(1, Math.round(x))
    const py = Math.max(1, Math.round(y))
    if (this.ensureAttached(wc)) {
      try {
        await wc.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py })
        await sleep(60)
        await wc.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', buttons: 1, clickCount: 1 })
        await sleep(40)
        await wc.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', buttons: 0, clickCount: 1 })
        return
      } catch {
        /* 退回 sendInputEvent */
      }
    }
    wc.sendInputEvent({ type: 'mouseMove', x: px, y: py })
    await sleep(70)
    wc.sendInputEvent({ type: 'mouseDown', x: px, y: py, button: 'left', clickCount: 1 })
    await sleep(50)
    wc.sendInputEvent({ type: 'mouseUp', x: px, y: py, button: 'left', clickCount: 1 })
  }

  private async pressKey(keyCode: string): Promise<void> {
    const wc = this.wc()
    if (!wc) return
    if (keyCode === 'Escape' && this.ensureAttached(wc)) {
      try {
        const base = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }
        await wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', ...base })
        await wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
        await sleep(200)
        return
      } catch {
        /* 退回 sendInputEvent */
      }
    }
    wc.sendInputEvent({ type: 'keyDown', keyCode })
    wc.sendInputEvent({ type: 'keyUp', keyCode })
    await sleep(200)
  }

  async getUiState(): Promise<DoubaoUiState | null> {
    if (!this.view) return null
    return await this.exec<DoubaoUiState>(buildUiStateScript(this.selectors()))
  }

  async readMenu(): Promise<DoubaoMenuState | null> {
    if (!this.view) return null
    return await this.exec<DoubaoMenuState>(buildMenuStateScript(this.selectors()))
  }

  /** 确保「对话 / 工作」切到「工作」（工作模式才会有完整的模型菜单） */
  async ensureWorkMode(): Promise<boolean> {
    const st = await this.getUiState()
    if (!st) return false
    if (st.mode === 'work') return true
    const btn = st.modeButtons.find((b) => b.text.includes('工作'))
    if (!btn) return false
    await this.mouseClick(btn.x, btn.y)
    for (let i = 0; i < 24; i++) {
      await sleep(300)
      const s2 = await this.getUiState()
      if (s2?.mode === 'work') {
        await sleep(300)
        return true
      }
    }
    return false
  }

  /** 打开模型菜单并返回菜单里读到的内容；打不开返回 null */
  async openMenu(): Promise<DoubaoMenuState | null> {
    let m = await this.readMenu()
    if (m?.open) return m
    for (let attempt = 0; attempt < 3; attempt++) {
      const st = await this.getUiState()
      const b = st?.modelButton
      if (!b) return null
      await this.mouseClick(b.x, b.y)
      for (let i = 0; i < 12; i++) {
        await sleep(250)
        m = await this.readMenu()
        if (m?.open) return m
      }
    }
    return m ?? null
  }

  async closeMenu(): Promise<void> {
    const m = await this.readMenu()
    if (!m?.open) return
    await this.pressKey('Escape')
    await sleep(250)
    const m2 = await this.readMenu()
    if (m2?.open) {
      const st = await this.getUiState()
      if (st?.modelButton) {
        await this.mouseClick(st.modelButton.x, st.modelButton.y)
        await sleep(300)
      }
    }
  }

  /** 读取豆包工作模式模型菜单（只读；会把页面切到「工作」模式） */
  async listModels(): Promise<DoubaoModelInfo[]> {
    const view = this.ensureView()
    if (!view.webContents.getURL()) {
      await view.webContents.loadURL(CHAT_URL).catch((e: unknown) => {
        this.lastLoadError = String(e)
      })
    }
    const p = await this.waitForInput(20000)
    if (!p?.input.found) throw new Error('豆包页面还没加载好（找不到输入框）：请点右上角「豆包」状态胶囊打开豆包窗口稍等片刻')
    const st = await this.getUiState()
    let work = st?.mode === 'work'
    if (!work) work = await this.ensureWorkMode()
    if (!work) {
      throw new Error('无法切到豆包「工作」模式：请先点右上角「豆包」状态胶囊，在豆包窗口里把「对话 / 工作」切到「工作」（或点「新对话」回到首页）后再试')
    }
    const menu = await this.openMenu()
    if (!menu?.open) throw new Error('没能打开豆包模型菜单（页面可能改版或尚未加载完成）')
    const models: DoubaoModelInfo[] = menu.items.map((it, idx) => ({
      id: `doubao:${it.key}`,
      key: it.key,
      name: it.name,
      tag: it.tag || null,
      order: idx
    }))
    await this.closeMenu()
    if (models.length === 0) throw new Error('豆包模型菜单里没有读到任何模型')
    return models
  }

  /** 在模型菜单里点选目标模型，并校验输入框下方按钮文字是否变成目标模型名 */
  async selectModel(target: { key: string; name: string }): Promise<{ ok: boolean; current: string }> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const menu = await this.openMenu()
      if (!menu?.open) break
      let pt = await this.exec<{ ok: boolean; x?: number; y?: number; inside?: boolean }>(
        buildMenuItemPointScript(this.selectors(), target, true)
      )
      if (!pt?.ok) {
        await this.closeMenu()
        return { ok: false, current: (await this.getUiState())?.modelButton?.text ?? '' }
      }
      if (!pt.inside) {
        await sleep(400)
        pt = await this.exec<{ ok: boolean; x?: number; y?: number; inside?: boolean }>(
          buildMenuItemPointScript(this.selectors(), target, false)
        )
      }
      if (!pt?.ok || !pt.inside) {
        await this.closeMenu()
        break
      }
      await this.mouseClick(pt.x ?? 0, pt.y ?? 0)
      for (let i = 0; i < 8; i++) {
        await sleep(350)
        const st = await this.getUiState()
        const cur = st?.modelButton?.text ?? ''
        if (cur && target.name && cur.includes(target.name)) return { ok: true, current: cur }
        if (st && !st.menuOpen && i >= 3) break
      }
    }
    const st = await this.getUiState()
    return { ok: false, current: st?.modelButton?.text ?? '' }
  }

  /** 设置推理强度（自动 / 低 / 中 / 高）；返回设置后菜单里读到当前值 */
  async setReasoning(level: DoubaoReasoningLevel): Promise<{ ok: boolean; current: string }> {
    const label = REASONING_LABEL[level] ?? '自动'
    const menu = await this.openMenu()
    if (!menu?.open || !menu.reasoning) {
      await this.closeMenu()
      throw new Error('豆包模型菜单里没有「推理强度」选项')
    }
    if (menu.reasoning.value === label) {
      await this.closeMenu()
      return { ok: true, current: label }
    }
    await this.mouseClick(menu.reasoning.x, menu.reasoning.y)
    let opt: DoubaoSubItem | undefined
    for (let i = 0; i < 10 && !opt; i++) {
      await sleep(300)
      const m = await this.readMenu()
      opt =
        m?.submenu.find((o) => o.text === label) ||
        m?.submenu.find((o) => o.text.split('\n')[0]?.trim() === label)
    }
    if (!opt) {
      await this.closeMenu()
      throw new Error('没能展开「推理强度」选项')
    }
    await this.mouseClick(opt.x, opt.y)
    await sleep(500)
    const m2 = await this.openMenu()
    const cur = m2?.reasoning?.value ?? ''
    await this.closeMenu()
    return { ok: cur === label || cur.includes(label), current: cur || label }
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
      // 记下任务开始前的豆包会话 id：任务结束后只有「新出现」的那条会话才会被自动删除
      const beforeId = this.currentConversationId()
      try {
        return await this.doSend(text, opts)
      } finally {
        await this.deleteCreatedConversation(beforeId)
      }
    })
  }

  /** 从当前页面 URL 取豆包会话 id（/chat/<数字>）；不在会话页返回 null */
  private currentConversationId(): string | null {
    const view = this.view
    if (!view || view.webContents.isDestroyed()) return null
    const m = /^https:\/\/(?:www\.)?doubao\.com\/chat\/(\d+)/.exec(view.webContents.getURL())
    return m ? m[1] : null
  }

  private autoDeleteEnabled(): boolean {
    try {
      return this.opts.autoDeleteConversation ? this.opts.autoDeleteConversation() !== false : true
    } catch {
      return true
    }
  }

  /**
   * 用完自动删会话（v0.3.2）：任务结束后删掉这次在豆包侧新建的会话（豆包「删除对话」同一个接口）。
   * 只删「开始前不存在、发送后 URL 变成的新会话」；复用旧会话（newChat=false）或没进会话页时不动。
   * 删除失败不影响任务结果，记入 lastAutoDelete，并在下一次任务结束时自动补删。
   */
  private async deleteCreatedConversation(beforeId: string | null): Promise<void> {
    if (!this.autoDeleteEnabled()) return
    const view = this.view
    if (!view || view.webContents.isDestroyed()) return
    if (!/^https:\/\/(?:www\.)?doubao\.com\//.test(view.webContents.getURL())) return
    const targets: string[] = []
    for (const id of this.pendingCleanup) targets.push(id)
    const afterId = this.currentConversationId()
    if (afterId && afterId !== beforeId && !this.pendingCleanup.has(afterId)) targets.push(afterId)
    for (const id of targets) {
      const r = await this.exec<{ ok: boolean; status?: number; statusCode?: number | null; desc?: string }>(
        buildDeleteConversationScript(id)
      )
      const ok = r?.ok === true
      this.lastAutoDelete = { id, ok, at: Date.now(), desc: r?.desc ?? null }
      if (ok) this.pendingCleanup.delete(id)
      else {
        this.pendingCleanup.add(id)
        console.warn('[doubao] 自动删除豆包会话失败：', id, r)
      }
    }
  }

  private async doSend(text: string, opts: SendOptions): Promise<string> {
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

    // 3.5) 豆包账号模型：切到「工作」模式 → 在模型菜单里选模型 → 可选推理强度
    if (opts.modelKey) {
      const work = await this.ensureWorkMode()
      if (!work) {
        throw new Error('找不到豆包「对话 / 工作」切换，无法选择豆包账号模型：请先新建对话回到首页后再试')
      }
      await sleep(400)
      const target = { key: opts.modelKey, name: opts.modelName ?? '' }
      const picked = await this.selectModel(target)
      if (!picked.ok) {
        const st = await this.status()
        if (!st.loggedIn) {
          throw new Error(
            `切换豆包模型「${target.name || target.key}」需要先登录：当前是游客态，选模型会被豆包重置。请点右上角「豆包」状态胶囊，在弹出的豆包窗口里扫码登录后再试。`
          )
        }
        throw new Error(
          `切换豆包模型失败：目标「${target.name || target.key}」，输入框下方当前显示「${picked.current || '未知'}」`
        )
      }
      if (opts.reasoning && opts.reasoning !== 'auto') {
        try {
          await this.setReasoning(opts.reasoning)
        } catch {
          /* 推理强度是尽力而为，失败不影响发送 */
        }
      }
      this.assertAlive(signal)
      p = await this.waitForInput(8000)
      if (!p?.input.found) throw new Error('选完模型后找不到豆包输入框（页面可能重新加载了）')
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
      let iter = 0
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
        iter += 1
        const r = await this.exec<{ text: string; generating: boolean; via: string | null }>(buildReadScript(sel, text))
        if (!r) continue
        const cur = (r.text || '').trim()
        const isNew = cur.length > 0 && cur !== baselineText
        if (!isNew) {
          // 游客态 / 登录失效：发送后弹出登录窗口、永远不会有回复 → 及时报错，别让用户干等超时
          if (!lastText && iter % 12 === 0 && Date.now() - startedAt > 8000) {
            const wall = await this.exec<{ wall: boolean; hit: string }>(buildLoginWallScript())
            if (wall?.wall) {
              await this.clickStop().catch(() => undefined)
              throw new Error(
                `豆包弹出了登录窗口（${wall.hit || '登录'}）：当前游客态或登录已失效，需要登录后才能生成回复。请点右上角「豆包」状态胶囊，在弹出的豆包窗口里登录（扫码 / 手机号）后再试。`
              )
            }
          }
          continue
        }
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