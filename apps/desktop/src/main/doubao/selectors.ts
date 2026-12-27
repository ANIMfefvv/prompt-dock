import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { selectorsPath, ensureDataDir } from '../paths'

/**
 * 选择器表（外置可编辑：%APPDATA%\promptdock\selectors.json）。
 * 每个控件给多个候选，按顺序尝试：先 CSS 选择器，再可见文案（中/英）。
 * 豆包网页改版时：改这个 JSON（或等后续版本“校准向导”写回）即可，不用重装。
 *
 * 默认值已按 2026-12-26 实测 doubao.com/chat 的页面结构校准：
 *  - 输入区是 tiptap/ProseMirror 的 contenteditable DIV（[data-testid="chat_input_input"] 只是它的外层容器）
 *  - 发送按钮 [data-testid="chat_input_send_button"] 只在输入框有内容时出现
 *  - 生成中会出现打断按钮 [data-testid="chat_input_local_break_button"]
 *  - 新对话按钮 [data-testid="create_conversation_button"]
 *  - 登录入口 [data-testid="to_login_button"]
 *  - 助手回复容器 [data-testid="receive_message"]（其中还夹着推荐追问 suggest_message_list，取文本时需剔除）
 */
export interface SelectorCandidate {
  css?: string
  text?: string
}

export type ControlKey =
  | 'input'
  | 'send'
  | 'stop'
  | 'newChat'
  | 'reply'
  | 'login'
  | 'deepThink'
  | 'webSearch'
  | 'modeSwitch'
  | 'modelButton'
  | 'modelMenu'
  | 'modelItem'

export interface SelectorConfig {
  version: number
  note: string
  controls: Record<ControlKey, SelectorCandidate[]>
}

export const SELECTORS_VERSION = 3

export const DEFAULT_SELECTORS: SelectorConfig = {
  version: SELECTORS_VERSION,
  note: 'PromptDock 豆包网页驱动选择器表（v0.3.1 实测校准：新增 对话/工作 切换与工作模式模型菜单；可在本文件微调后保存生效，无需重装）',
  controls: {
    input: [
      { css: '[data-testid="chat_input"] [contenteditable="true"]' },
      { css: 'div[contenteditable="true"]' },
      { css: 'textarea' },
      { css: '[data-testid="chat_input_input"]' }
    ],
    send: [
      { css: '[data-testid="chat_input_send_button"]' },
      { css: 'button[data-testid*="send"]' },
      { css: 'button[aria-label*="发送"]' },
      { css: '[aria-label*="Send"]' },
      { css: 'button[type="submit"]' }
    ],
    stop: [
      { css: '[data-testid="chat_input_local_break_button"]' },
      { css: '[data-testid="chat_input_stop_button"]' },
      { css: '[data-testid*="stop"]' },
      { css: 'button[aria-label*="停止"]' },
      { css: '[aria-label*="Stop"]' }
    ],
    newChat: [
      { css: '[data-testid="create_conversation_button"]' },
      { css: '[data-testid="new_chat_button"]' },
      { css: '[data-testid*="new_chat"]' },
      { text: '新对话' },
      { text: '新建对话' },
      { text: 'New chat' }
    ],
    reply: [
      { css: '[data-testid="receive_message"]' },
      { css: '.flow-markdown-body' },
      { css: '[class*="markdown-body"]' }
    ],
    login: [{ css: '[data-testid="to_login_button"]' }, { css: '[data-testid*="login"] button' }, { text: '登录' }],
    deepThink: [
      { css: '[data-testid*="deep_think"]' },
      { css: '[data-testid*="reasoning"]' },
      { text: '深度思考' },
      { text: 'Deep Think' }
    ],
    webSearch: [
      { css: '[data-testid*="web_search"]' },
      { css: '[data-testid*="search_switch"]' },
      { text: '联网搜索' },
      { text: '联网' }
    ],
    // ↓ v0.3.1：工作模式（豆包账号模型）相关
    modeSwitch: [{ css: '[data-testid="conversation-mode-switch"]' }],
    modelButton: [{ css: '[data-testid="chat_input_action_model"]' }],
    modelMenu: [{ css: '[role="menu"]' }],
    modelItem: [{ css: '[role="menuitem"]' }]
  }
}

function sanitizeList(def: SelectorCandidate[], user: unknown): SelectorCandidate[] {
  if (!Array.isArray(user)) return def
  const list = user.filter(
    (x): x is SelectorCandidate =>
      typeof x === 'object' &&
      x !== null &&
      (typeof (x as SelectorCandidate).css === 'string' || typeof (x as SelectorCandidate).text === 'string')
  )
  return list.length > 0 ? list : def
}

/**
 * 读取用户目录的 selectors.json；不存在则写出默认文件。
 * 版本策略：文件里的 version 与内置版本不同（旧版默认 / 用户手动改过版本号以外的情况）时——
 *  - 用户改过内容但没升版本：仍然按用户文件合并（逐控件回退默认）
 *  - 文件是旧版默认（version < 内置版本）：备份为 selectors.v{n}.bak.json 并重写为新默认，避免旧默认覆盖实测新值
 */
export function loadSelectors(): { config: SelectorConfig; source: 'user' | 'default' } {
  const file = selectorsPath()
  try {
    ensureDataDir()
    if (!existsSync(file)) {
      writeFileSync(file, JSON.stringify(DEFAULT_SELECTORS, null, 2) + '\n', 'utf8')
      return { config: DEFAULT_SELECTORS, source: 'default' }
    }
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<SelectorConfig>
    const ver = typeof raw.version === 'number' ? raw.version : 0
    if (ver < SELECTORS_VERSION) {
      try {
        renameSync(file, `${file}.v${ver}.bak.json`)
      } catch {
        /* 备份失败不阻塞 */
      }
      writeFileSync(file, JSON.stringify(DEFAULT_SELECTORS, null, 2) + '\n', 'utf8')
      return { config: DEFAULT_SELECTORS, source: 'default' }
    }
    const controls = { ...DEFAULT_SELECTORS.controls }
    const userControls = (raw.controls ?? {}) as Partial<Record<ControlKey, unknown>>
    for (const key of Object.keys(controls) as ControlKey[]) {
      controls[key] = sanitizeList(DEFAULT_SELECTORS.controls[key], userControls[key])
    }
    return {
      config: { version: ver, note: typeof raw.note === 'string' ? raw.note : DEFAULT_SELECTORS.note, controls },
      source: 'user'
    }
  } catch {
    return { config: DEFAULT_SELECTORS, source: 'default' }
  }
}