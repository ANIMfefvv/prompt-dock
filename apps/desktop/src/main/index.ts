import { app, BrowserWindow, ipcMain, shell, type IpcMainInvokeEvent, type Rectangle } from 'electron'
import { join } from 'node:path'
import { OPTIMIZE_MODES, type OptimizeMode } from '@promptdock/core'
import { AppDb } from './db'
import { dbPath, ensureDataDir, selectorsPath } from './paths'
import { DoubaoWebDriver } from './doubao/driver'
import { DoubaoWebProvider } from './providers/doubao-web'
import { OptimizeService, type JobEvent } from './optimize-service'

const APP_NAME = 'PromptDock'

// 统一数据目录：%APPDATA%\promptdock（数据库、selectors.json、豆包登录分区 Partitions\doubao 都在这里）
app.setName(APP_NAME)
app.setPath('userData', join(app.getPath('appData'), 'promptdock'))

let mainWindow: BrowserWindow | null = null
let db: AppDb | null = null
let driver: DoubaoWebDriver | null = null
let service: OptimizeService | null = null

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0f1115',
    title: `${APP_NAME} 提示坞`,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })

  win.once('ready-to-show', () => win.show())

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

  handle('app:get-info', () => ({
    name: APP_NAME,
    version: app.getVersion(),
    phase: 'P1',
    phaseLabel: '核心闭环',
    electron: process.versions.electron,
    chromium: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    dataDir: ensureDataDir(),
    dbPath: dbPath(),
    selectorsPath: selectorsPath()
  }))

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
    const o = (opts ?? {}) as { limit?: unknown; offset?: unknown }
    const limit = typeof o.limit === 'number' ? Math.min(Math.max(1, Math.floor(o.limit)), 200) : 60
    const offset = typeof o.offset === 'number' ? Math.max(0, Math.floor(o.offset)) : 0
    return database.listHistory(limit, offset)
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

    registerIpcHandlers()
    mainWindow = createMainWindow()
    mainWindow.on('closed', () => {
      mainWindow = null
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow()
      }
    })
  })

  app.on('before-quit', () => {
    driver?.dispose()
    db?.close()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}