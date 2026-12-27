import type { SelectorConfig } from './selectors'

/**
 * 注入到豆包网页（WebContentsView 内的远程页面）执行的纯 DOM 脚本。
 * 只做读取与填值，不依赖 Electron 权限；所有函数自包含（通过字符串注入，不能引用模块作用域变量）。
 */

const PRELUDE = String.raw`
  const __vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); if (!r || r.width < 1 || r.height < 1) return false; const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const __pool = () => Array.from(document.querySelectorAll('button,[role="button"],a,[class*="btn"],[class*="button"],[class*="item"],[class*="entry"],[class*="tab"],span,div')).filter((el) => __vis(el) && el.children.length <= 4 && (el.textContent || '').trim().length <= 40);
  const __find = (list) => {
    for (const c of list || []) {
      if (c.css) {
        let els = [];
        try { els = Array.from(document.querySelectorAll(c.css)); } catch (e) {}
        const el = els.filter(__vis).pop();
        if (el) return { el, via: 'css:' + c.css };
      }
      if (c.text) {
        const pool = __pool();
        const el = pool.find((e) => (e.textContent || '').trim().includes(c.text));
        if (el) return { el, via: 'text:' + c.text };
      }
    }
    return null;
  };
  const __text = (el) => ((el && (el.innerText || el.textContent)) || '').trim();
  const __reply = (sel, promptText) => {
    const prompt = (promptText || '').trim();
    const clean = (container) => {
      const textEls = Array.from(container.querySelectorAll('[data-testid="message_text_content"]')).filter(__vis);
      if (textEls.length) return textEls.map(__text).filter((t) => t.length > 0).join('\n\n');
      const clone = container.cloneNode(true);
      try { clone.querySelectorAll('[data-testid="suggest_message_list"], [data-testid*="suggest_message"]').forEach((x) => x.remove()); } catch (e) {}
      return __text(clone);
    };
    // 首选：豆包当前结构的“助手回复”容器 receive_message（去掉其中的推荐追问）
    const containers = Array.from(document.querySelectorAll('[data-testid="receive_message"]')).filter(__vis);
    if (containers.length) {
      const last = containers[containers.length - 1];
      const text = clean(last);
      if (text && !(prompt && text === prompt)) return { text, via: 'css:[data-testid="receive_message"]', count: containers.length };
    }
    // 回退：只含 message_text_content 的旧结构（排除用户自己发的气泡）
    const isUserBubble = (el) => {
      try { if (el.closest('[data-testid*="send_message"], [class*="send-message"], [class*="send_message"]')) return true; } catch (e) {}
      return prompt.length > 0 && __text(el) === prompt;
    };
    const viaList = (sel.controls.reply || []).filter((c) => c.css);
    for (const c of viaList) {
      let els = [];
      try { els = Array.from(document.querySelectorAll(c.css)); } catch (e) {}
      els = els.filter((el) => __vis(el) && !isUserBubble(el));
      if (els.length) {
        const text = clean(els[els.length - 1]);
        if (text) return { text, via: 'css:' + c.css, count: els.length };
      }
    }
    return { text: '', via: null, count: 0 };
  };
`

function iife(args: unknown, body: string): string {
  const a = JSON.stringify(args)
  return `(function(){ const A = ${a}; ${PRELUDE} ${body} })()`
}

export interface ProbeResult {
  href: string
  title: string
  readyState: string
  input: { found: boolean; via: string | null; tag?: string }
  send: { found: boolean; via: string | null }
  stop: { found: boolean; via: string | null }
  newChat: { found: boolean; via: string | null }
  login: { found: boolean; via: string | null }
  reply: { count: number; via: string | null; tail: string }
}

export function buildProbeScript(sel: SelectorConfig): string {
  return iife({ sel }, String.raw`
    const s = A.sel;
    const input = __find(s.controls.input);
    const send = __find(s.controls.send);
    const stop = __find(s.controls.stop);
    const newChat = __find(s.controls.newChat);
    const login = __find(s.controls.login);
    const rep = __reply(s, '');
    return {
      href: location.href,
      title: document.title,
      readyState: document.readyState,
      input: input ? { found: true, via: input.via, tag: input.el.tagName } : { found: false, via: null },
      send: send ? { found: true, via: send.via } : { found: false, via: null },
      stop: stop ? { found: true, via: stop.via } : { found: false, via: null },
      newChat: newChat ? { found: true, via: newChat.via } : { found: false, via: null },
      login: login ? { found: true, via: login.via } : { found: false, via: null },
      reply: { count: rep.count, via: rep.via, tail: rep.text.slice(-160) }
    };
  `)
}

export function buildNewChatScript(sel: SelectorConfig): string {
  return iife({ sel }, String.raw`
    const f = __find(A.sel.controls.newChat);
    if (!f) return { ok: false, reason: 'new-chat-not-found' };
    try { f.el.click(); } catch (e) { return { ok: false, reason: 'click-failed' }; }
    return { ok: true, via: f.via };
  `)
}

export function buildFillScript(sel: SelectorConfig, text: string): string {
  return iife({ sel, text }, String.raw`
    const f = __find(A.sel.controls.input);
    if (!f) return { ok: false, reason: 'input-not-found' };
    const el = f.el;
    const text = A.text;
    try { el.focus(); } catch (e) {}
    const tag = (el.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'INPUT') {
      const proto = tag === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, text); else el.value = text;
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' })); } catch (e) { el.dispatchEvent(new Event('input', { bubbles: true })); }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: el.value.length > 0, via: f.via, method: 'native-setter', length: el.value.length };
    }
    const isEditable = el.isContentEditable === true || el.getAttribute('contenteditable') === 'true';
    if (!isEditable) return { ok: false, reason: 'input-not-editable', via: f.via, tag };
    let done = false;
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      if (selection) { selection.removeAllRanges(); selection.addRange(range); }
      done = document.execCommand('insertText', false, text);
    } catch (e) {}
    if (!done || __text(el).length === 0) {
      el.textContent = text;
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' })); } catch (e) { el.dispatchEvent(new Event('input', { bubbles: true })); }
    }
    return { ok: __text(el).length > 0, via: f.via, method: 'contenteditable', length: __text(el).length };
  `)
}

export function buildSendScript(sel: SelectorConfig): string {
  return iife({ sel }, String.raw`
    const f = __find(A.sel.controls.send);
    if (!f) return { ok: false, reason: 'send-not-found' };
    const el = f.el;
    const disabled = el.disabled === true || el.getAttribute('aria-disabled') === 'true' || /disabled/i.test(String(el.className || ''));
    if (disabled) return { ok: false, reason: 'send-disabled', via: f.via };
    try { el.click(); } catch (e) { return { ok: false, reason: 'click-failed', via: f.via }; }
    return { ok: true, via: f.via };
  `)
}

export function buildStopScript(sel: SelectorConfig): string {
  return iife({ sel }, String.raw`
    const f = __find(A.sel.controls.stop);
    if (!f) return { ok: false, reason: 'stop-not-found' };
    try { f.el.click(); } catch (e) { return { ok: false, reason: 'click-failed' }; }
    return { ok: true, via: f.via };
  `)
}

export function buildReadScript(sel: SelectorConfig, promptText: string): string {
  return iife({ sel, promptText }, String.raw`
    const rep = __reply(A.sel, A.promptText);
    const stop = __find(A.sel.controls.stop);
    return { text: rep.text, via: rep.via, count: rep.count, generating: !!stop };
  `)
}

export function buildToggleScript(sel: SelectorConfig, key: 'deepThink' | 'webSearch', desired: boolean): string {
  return iife({ sel, key, desired }, String.raw`
    const f = __find(A.sel.controls[A.key]);
    if (!f) return { ok: false, reason: 'not-found' };
    const el = f.el;
    let state = null;
    const aria = el.getAttribute('aria-pressed') !== null ? el.getAttribute('aria-pressed') : el.getAttribute('aria-checked');
    if (aria === 'true' || aria === 'false') state = aria === 'true';
    if (state === null) {
      let scope = el;
      try { scope = el.closest('button, [role="button"], [class*="switch"], [class*="toggle"]') || el; } catch (e) {}
      const cls = String(el.className || '') + ' ' + String(scope.className || '');
      const dataState = scope.getAttribute('data-state') || el.getAttribute('data-state') || '';
      if (/^(on|checked|active|open|true)$/i.test(dataState)) state = true;
      else if (/^(off|unchecked|inactive|closed|false)$/i.test(dataState)) state = false;
      else if (/(^|[\s_-])(active|selected|checked|enabled|on)([\s_-]|$)/i.test(cls)) state = true;
      else if (/(^|[\s_-])(switch|toggle)([\s_-]|$)/i.test(cls)) state = false;
    }
    if (state === null) return { ok: false, reason: 'state-unknown', via: f.via };
    if (state === A.desired) return { ok: true, changed: false, state, via: f.via };
    try { el.click(); } catch (e) { return { ok: false, reason: 'click-failed', via: f.via }; }
    return { ok: true, changed: true, state: A.desired, via: f.via };
  `)
}

// ---------- v0.3.1：工作模式（豆包账号模型）菜单 ----------

export interface UiPoint {
  text: string
  active: boolean
  x: number
  y: number
}

export interface DoubaoUiState {
  href: string
  title: string
  inputFound: boolean
  /** 首页「对话 / 工作」切换的当前态（离开首页/进入会话后可能为 null） */
  mode: 'work' | 'chat' | null
  modeButtons: UiPoint[]
  /** 输入框下方的模型按钮（工作模式显示模型名，对话模式显示“快速”等） */
  modelButton: { text: string; x: number; y: number } | null
  menuOpen: boolean
  loginButton: boolean
}

export interface DoubaoMenuItem {
  /** data-selector-key 原值；无 key 的项（如“自动”）为 "~名称" */
  key: string
  name: string
  tag: string
  selected: boolean
  x: number
  y: number
}

export interface DoubaoReasoningRow {
  label: string
  value: string
  x: number
  y: number
}

export interface DoubaoSubItem {
  text: string
  selected: boolean
  x: number
  y: number
}

export interface DoubaoMenuState {
  open: boolean
  bounds: { x: number; y: number; width: number; height: number } | null
  items: DoubaoMenuItem[]
  reasoning: DoubaoReasoningRow | null
  submenu: DoubaoSubItem[]
}

const SEL_HELPERS = String.raw`
  const __cssOf = (key, fb) => { const list = A.sel.controls[key] || []; const c = list.find((x) => x && x.css); return c ? c.css : fb; };
`

export function buildUiStateScript(sel: SelectorConfig): string {
  return iife({ sel }, SEL_HELPERS + String.raw`
    const input = __find(A.sel.controls.input);
    const sw = __find(A.sel.controls.modeSwitch);
    const modeButtons = [];
    let mode = null;
    if (sw) {
      const btns = Array.from(sw.el.querySelectorAll('button')).filter(__vis);
      for (const b of btns) {
        const r = b.getBoundingClientRect();
        const tokens = String(b.className || '').split(/\s+/);
        const active =
          b.getAttribute('aria-selected') === 'true' ||
          b.getAttribute('aria-checked') === 'true' ||
          b.getAttribute('data-state') === 'active' ||
          tokens.some((t) => t === 'active' || /-active$/.test(t) || t === 'selected' || /-selected$/.test(t));
        modeButtons.push({ text: __text(b), active, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) });
      }
      const a = modeButtons.find((b) => b.active);
      if (a) mode = /工作/.test(a.text) ? 'work' : /对话/.test(a.text) ? 'chat' : null;
    }
    let modelButton = null;
    const mbEls = Array.from(document.querySelectorAll(__cssOf('modelButton', '[data-testid="chat_input_action_model"]'))).filter(__vis);
    if (mbEls.length) {
      const r = mbEls[0].getBoundingClientRect();
      modelButton = { text: __text(mbEls[0]), x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    }
    const menuOpen = Array.from(document.querySelectorAll(__cssOf('modelMenu', '[role="menu"]'))).some((m) => __vis(m) && (m.innerText || '').includes('推理强度'));
    const loginBtn = __find(A.sel.controls.login);
    return {
      href: location.href,
      title: document.title,
      inputFound: !!input,
      mode,
      modeButtons,
      modelButton,
      menuOpen,
      loginButton: !!loginBtn
    };
  `)
}

export function buildMenuStateScript(sel: SelectorConfig): string {
  return iife({ sel }, SEL_HELPERS + String.raw`
    const menuCss = __cssOf('modelMenu', '[role="menu"]');
    const itemCss = __cssOf('modelItem', '[role="menuitem"]');
    const menus = Array.from(document.querySelectorAll(menuCss)).filter(__vis);
    let main = null;
    for (const m of menus) if ((m.innerText || '').includes('推理强度')) { main = m; break; }
    const out = { open: !!main, bounds: null, items: [], reasoning: null, submenu: [] };
    if (main) {
      const r = main.getBoundingClientRect();
      out.bounds = { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
      const its = Array.from(main.querySelectorAll(itemCss)).filter(__vis);
      for (const it of its) {
        const ir = it.getBoundingClientRect();
        const x = Math.round(ir.x + ir.width / 2);
        const y = Math.round(ir.y + ir.height / 2);
        const raw = (it.innerText || '').trim();
        if (raw.includes('推理强度')) {
          const parts = raw.split('\n').map((t) => t.trim()).filter(Boolean);
          out.reasoning = { label: '推理强度', value: parts.length > 1 ? parts[parts.length - 1] : '', x, y };
          continue;
        }
        const nameEl = it.querySelector('[title]');
        const name = nameEl ? (nameEl.getAttribute('title') || '').trim() : '';
        if (!name) continue;
        const key = it.getAttribute('data-selector-key') || '~' + name;
        const tagEl = it.querySelector('[data-selector-label]');
        const tag = tagEl ? (tagEl.innerText || '').trim() : '';
        const selected = it.getAttribute('data-model-selected') === 'true';
        out.items.push({ key, name, tag, selected, x, y });
      }
    }
    for (const m of menus) {
      if (m === main) continue;
      const its = Array.from(m.querySelectorAll(itemCss)).filter(__vis);
      for (const it of its) {
        const ir = it.getBoundingClientRect();
        const text = (it.innerText || '').trim();
        if (!text) continue;
        const selected =
          it.getAttribute('aria-checked') === 'true' ||
          it.getAttribute('data-state') === 'checked' ||
          it.getAttribute('data-model-selected') === 'true';
        out.submenu.push({ text, selected, x: Math.round(ir.x + ir.width / 2), y: Math.round(ir.y + ir.height / 2) });
      }
    }
    return out;
  `)
}

/** 页面是否弹出了登录墙（豆包在游客态/登录失效时发送消息后会弹出登录窗口） */
export function buildLoginWallScript(): string {
  return iife({}, String.raw`
    const pat = /(使用豆包或飞书账[号帐]登录|扫码登录|手机号登录|验证码登录|一键登录|抖音一键登录|飞书一键登录)/;
    const txt = (document.body && document.body.innerText) || '';
    const m = txt.match(pat);
    return { wall: !!m, hit: m ? m[0] : '' };
  `)
}

/** 在主菜单里定位某个模型项的中心点；scroll=true 时先把它滚到可视区域中间 */
export function buildMenuItemPointScript(
  sel: SelectorConfig,
  target: { key?: string; name?: string },
  scroll: boolean
): string {
  return iife({ sel, target, scroll }, SEL_HELPERS + String.raw`
    const menuCss = __cssOf('modelMenu', '[role="menu"]');
    const itemCss = __cssOf('modelItem', '[role="menuitem"]');
    const menus = Array.from(document.querySelectorAll(menuCss)).filter(__vis);
    let main = null;
    for (const m of menus) if ((m.innerText || '').includes('推理强度')) { main = m; break; }
    if (!main) return { ok: false, reason: 'menu-not-open' };
    const its = Array.from(main.querySelectorAll(itemCss)).filter(__vis);
    const key = A.target.key || '';
    const name = A.target.name || '';
    let el = null;
    if (key && key.charAt(0) !== '~') el = its.find((it) => it.getAttribute('data-selector-key') === key) || null;
    if (!el && name) el = its.find((it) => { const n = it.querySelector('[title]'); return n && (n.getAttribute('title') || '').trim() === name; }) || null;
    if (!el && key && key.charAt(0) === '~') el = its.find((it) => { const n = it.querySelector('[title]'); return n && (n.getAttribute('title') || '').trim() === key.slice(1); }) || null;
    if (!el) return { ok: false, reason: 'item-not-found' };
    if (A.scroll) { try { el.scrollIntoView({ block: 'center' }); } catch (e) {} }
    const r = el.getBoundingClientRect();
    const mr = main.getBoundingClientRect();
    const inside = r.top >= mr.top - 1 && r.bottom <= mr.bottom + 1 && r.height > 0;
    return { ok: true, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), inside };
  `)
}

/**
 * 删除本次任务在豆包侧新建的会话 —— 与豆包网页「删除对话」发出的同一个接口：
 * POST /im/conversation/batch_del_user_conv（cmd 4171，conversation_type 3 = 工作模式对话）。
 * 在同源页面上下文里 fetch（credentials: include，自动带登录 cookie），不经过页面 DOM。
 * 注意 Content-Type 必须带「; encoding=utf-8」，否则豆包返回 712012002 不支持编码类型。
 */
export function buildDeleteConversationScript(conversationId: string): string {
  return `(async () => {
    const id = ${JSON.stringify(conversationId)};
    try {
      const qs = 'version_code=20800&language=zh&device_platform=web&doubao_device_platform=web&aid=497858&os=windows&real_aid=497858&pkg_type=release_version&pc_version=3.51.4&doubao_pc_version=3.51.4';
      const body = {
        cmd: 4171,
        uplink_body: { batch_delete_user_conversation_uplink_body: { conversation_id: [id], delete_all: false, conversation_type: 3 } },
        sequence_id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(16).slice(2),
        channel: 2,
        version: '1'
      };
      const r = await fetch('/im/conversation/batch_del_user_conv?' + qs, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json; encoding=utf-8' },
        body: JSON.stringify(body)
      });
      const text = await r.text();
      let j = null;
      try { j = JSON.parse(text); } catch (e) {}
      const dl = j && j.downlink_body && j.downlink_body.batch_delete_user_conversation_downlink_body;
      const done = !!(dl && dl.result && dl.result[id] === true);
      const ok = r.ok && !!j && j.status_code === 0 && done;
      return { ok, status: r.status, statusCode: j ? j.status_code : null, desc: (j && j.status_desc) || text.slice(0, 200) };
    } catch (e) {
      return { ok: false, status: 0, statusCode: null, desc: String((e && e.message) || e) };
    }
  })()`
}
