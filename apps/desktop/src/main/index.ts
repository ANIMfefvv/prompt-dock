import { app, BrowserWindow, ipcMain, nativeTheme, shell, type IpcMainInvokeEvent, type Rectangle } from 'electron'
import { join } from 'node:path'
import { OPTIMIZE_MODES, type OptimizeMode } from '@promptdock/core'
import { AppDb } from './db'
import { dbPath, ensureDataDir, selectorsPath } from './paths'
import { DoubaoWebDriver } from './doubao/driver'
import { DoubaoWebProvider } from './providers/doubao-web'
import { OptimizeService, type JobEvent } from './optimize-service'
import { McpService } from './mcp/server'

const APP_NAME = 'PromptDock'

// 统一数据目录：%APPDATA%\promptdock（数据库、selectors.json、豆包登录分区 Partitions\doubao 都在这里）
app.setName(APP_NAME)
app.setPath('userData', join(app.getPath('appData'), 'promptdock'))

let mainWindow: BrowserWindow | null = null
let db: AppDb | null = null
let driver: DoubaoWebDriver | null = null
let service: OptimizeService | null = null
let mcp: McpService | null = null

const TITLEBAR_LIGHT = '#f5f5f7'
const TITLEBAR_DARK = '#1c1c1e'

function titleBarOverlayColors(): { color: string; symbolColor: string } {
  const dark = nativeTheme.shouldUseDarkColors
  return dark ? { color: TITLEBAR_DARK, symbolColor: '#f5f5f7' } : { color: TITLEBAR_LIGHT, symbolColor: '#1d1d1f' }
}

function applyTitleBarTheme(win: BrowserWindow): void {
  if (process.platform !== 'win32') return
  try {
    win.setTitleBarOverlay({ ...titleBarOverlayColors(), height: 52 })
  } catch {
    /* 旧系统不支持时忽略 */
  }
}

function createMainWindow(): BrowserWindow {
  const isMac = process.platform === 'darwin'
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1060,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#f5f5f7',
    title: `${APP_NAME} 提示坞`,
    // 无边框标题栏：Windows 上是右上角原生窗口控制按钮叠加（titleBarOverlay），macOS 是红绿灯内嵌
    ...(isMac
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 18 } }
      : { titleBarStyle: 'hidden' as const, titleBarOverlay: { ...titleBarOverlayColors(), height: 52 } }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })

  win.once('ready-to-show', () => win.show())

  // 渲染层通过该事件拿到「当前是否深色」，用于窗口控制区配色
  win.webContents.once('did-finish-load', () => {
    win.webContents.send('theme:changed', nativeTheme.shouldUseDarkColors ? 'dark' : 'light')
  })

  // 安全基线：默认拒绝新窗口；仅 https 链接交给系统浏览器
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    try {
      if (new URL(url).origin !== new URL(win.webContents.getURL()).origin) {
        event.preventDefault()
      }
    } catch {
      event.preventDefault()
    }
  })

  const rendererUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && rendererUrl) {
    void win.loadURL(rendererUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

// ---------- IPC ----------

type Handler<T> = (event: IpcMainInvokeEvent, ...args: unknown[]) => T

/** 只接受来自主窗口渲染层的调用 */
function handle<T>(channel: string, fn: Handler<T>): void {
  ipcMain.handle(channel, (event, ...args) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) {
      throw new Error(`Blocked IPC from unexpected sender: ${channel}`)
    }
    return fn(event, ...args)
  })
}

interface OptReq {
  text?: unknown
  mode?: unknown
  deepThink?: unknown
  webSearch?: unknown
  newChat?: unknown
}

function parseMode(v: unknown, fallback: OptimizeMode = 'basic-user'): OptimizeMode {
  const ids = OPTIMIZE_MODES.map((m) => m.id) as string[]
  return typeof v === 'string' && ids.includes(v) ? (v as OptimizeMode) : fallback
}

function parseBounds(v: unknown): Rectangle {
  const b = (v ?? {}) as Record<string, unknown>
  const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : 0)
  return { x: num(b.x), y: num(b.y), width: num(b.width), height: num(b.height) }
}

const SETTING_KEYS = new Set(['optimize.defaultMode', 'optimize.deepThink', 'optimize.webSearch', 'optimize.newChat'])

function registerIpcHandlers(): void {
  const database = db as AppDb
  const drv = driver as DoubaoWebDriver
  const svc = service as OptimizeService
  const mcpSvc = mcp as McpService

  handle('app:get-info', () => ({
    name: APP_NAME,
    version: app.getVersion(),
    phase: 'P2',
    phaseLabel: '双向 MCP',
    electron: process.versions.electron,
    chromium: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    dataDir: ensureDataDir(),
    dbPath: dbPath(),
    selectorsPath: selectorsPath()
  }))

  handle('app:theme', () => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light'))

  // ----- 豆包网页驱动 -----
  handle('doubao:status', () => drv.status())
  handle('doubao:show', (_e, bounds) => {
    drv.show(parseBounds(bounds))
    return drv.status()
  })
  handle('doubao:hide', () => {
    drv.hide()
    return true
  })
  handle('doubao:set-bounds', (_e, bounds) => {
    drv.setBounds(parseBounds(bounds))
    return true
  })
  handle('doubao:reload', async () => {
    await drv.reload()
    return drv.status()
  })
  handle('doubao:clear-session', async () => {
    await drv.clearSession()
    return drv.status()
  })
  handle('doubao:self-check', () => drv.selfCheck())

  // ----- 优化 / 迭代 -----
  handle('optimize:run', (_e, raw) => {
    const req = (raw ?? {}) as OptReq
    const text = typeof req.text === 'string' ? req.text.trim() : ''
    if (!text) throw new Error('请输入要优化的提示词')
    if (text.length > 20000) throw new Error('输入太长了（上限 20000 字）')
    return svc.startOptimize({
      text,
      mode: parseMode(req.mode),
      deepThink: req.deepThink === true,
      webSearch: req.webSearch === true,
      newChat: req.newChat !== false
    })
  })

  handle('optimize:iterate', (_e, raw) => {
    const req = (raw ?? {}) as OptReq & { parentId?: unknown; previous?: unknown; feedback?: unknown }
    const previous = typeof req.previous === 'string' ? req.previous.trim() : ''
    const feedback = typeof req.feedback === 'string' ? req.feedback.trim() : ''
    if (!previous) throw new Error('缺少上一版结果')
    if (!feedback) throw new Error('请填写修改意见')
    return svc.startIterate({
      parentId: typeof req.parentId === 'string' ? req.parentId : null,
      previous,
      feedback,
      mode: parseMode(req.mode),
      deepThink: req.deepThink === true,
      webSearch: req.webSearch === true,
      newChat: req.newChat !== false
    })
  })

  handle('optimize:cancel', (_e, jobId) => {
    if (typeof jobId !== 'string') return false
    return svc.cancel(jobId)
  })

  // ----- 历史 -----
  handle('history:list', (_e, opts) => {
    const o = (opts ?? {}) as { limit?: unknown; offset?: unknown; contextId?: unknown }
    const limit = typeof o.limit === 'number' ? Math.min(Math.max(1, Math.floor(o.limit)), 200) : 60
    const offset = typeof o.offset === 'number' ? Math.max(0, Math.floor(o.offset)) : 0
    const contextId = typeof o.contextId === 'string' && o.contextId ? o.contextId : undefined
    return database.listHistory(limit, offset, contextId)
  })
  handle('history:get', (_e, id) => (typeof id === 'string' ? database.getHistory(id) : null))
  handle('history:delete', (_e, id) => (typeof id === 'string' ? database.deleteHistory(id) : false))

  // ----- 设置 -----
  handle('settings:get', () => database.allSettings())
  handle('settings:set', (_e, key, value) => {
    if (typeof key !== 'string' || !SETTING_KEYS.has(key)) throw new Error(`Unknown setting: ${String(key)}`)
    database.setSetting(key, value)
    return database.allSettings()
  })

  // ----- MCP 服务（P2）-----
  handle('mcp:status', () => mcpSvc.status())
  handle('mcp:set-enabled', (_e, enabled) => mcpSvc.setEnabled(enabled === true))
  handle('mcp:set-port', (_e, port) => mcpSvc.setPort(typeof port === 'number' ? port : Number(port)))
  handle('mcp:restart', () => mcpSvc.restart())
  handle('mcp:regenerate-token', () => {
    mcpSvc.regenerateToken()
    return mcpSvc.status()
  })
  handle('mcp:audit-list', (_e, opts) => {
    const o = (opts ?? {}) as { limit?: unknown; offset?: unknown }
    const limit = typeof o.limit === 'number' ? Math.min(Math.max(1, Math.floor(o.limit)), 200) : 60
    const offset = typeof o.offset === 'number' ? Math.max(0, Math.floor(o.offset)) : 0
    return mcpSvc.listAudit(limit, offset)
  })
  handle('mcp:audit-clear', () => {
    mcpSvc.clearAudit()
    return true
  })
  handle('mcp:rollback', (_e, id) => (typeof id === 'string' ? mcpSvc.rollback(id) : { ok: false, message: '缺少审计 id' }))
}

const gotTheLock = app.requestSingleInstanceLock()

if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  void app.whenReady().then(() => {
    ensureDataDir()
    db = new AppDb(dbPath())
    const stale = db.markStaleRunningAsError()
    if (stale > 0) console.warn(`[db] ${stale} stale running history rows marked as error`)

    driver = new DoubaoWebDriver(() => mainWindow)
    const provider = new DoubaoWebProvider(driver)
    service = new OptimizeService(db, provider, (ev: JobEvent) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('optimize:event', ev)
    })

    mcp = new McpService(
      db,
      service,
      provider,
      { name: APP_NAME, version: app.getVersion(), dataDir: ensureDataDir() },
      async () => {
        const s = await driver!.status()
        return { viewCreated: s.viewCreated, loaded: s.loaded, loggedIn: s.loggedIn, loginBy: s.loginBy, url: s.url }
      }
    )

    registerIpcHandlers()
    mainWindow = createMainWindow()
    mainWindow.on('closed', () => {
      mainWindow = null
    })

    // 跟随系统深浅色：更新 Windows 标题栏按钮区配色并通知渲染层
    nativeTheme.on('updated', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        applyTitleBarTheme(mainWindow)
        mainWindow.webContents.send('theme:changed', nativeTheme.shouldUseDarkColors ? 'dark' : 'light')
      }
    })

    // 启动本地 MCP 服务（默认开启，监听 127.0.0.1；可在设置 → MCP 面板关闭或改端口）
    if (mcp.isEnabled()) {
      void mcp.start().then((s) => {
        if (s.error) console.warn(`[mcp] ${s.error}`)
      })
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow()
      }
    })
  })

  app.on('before-quit', () => {
    void mcp?.stop()
    driver?.dispose()
    db?.close()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}