import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * 统一数据目录：%APPDATA%\promptdock（跨版本稳定，不随包名/开发模式漂移）。
 * 在 app ready 之前调用 setPath 无效，因此这里只在被调用时计算路径。
 */
export function dataDir(): string {
  return join(app.getPath('appData'), 'promptdock')
}

export function ensureDataDir(): string {
  const dir = dataDir()
  mkdirSync(dir, { recursive: true })
  return dir
}

export function dbPath(): string {
  return join(dataDir(), 'promptdock.sqlite')
}

export function selectorsPath(): string {
  return join(dataDir(), 'selectors.json')
}

export function ensureParent(file: string): void {
  mkdirSync(dirname(file), { recursive: true })
}