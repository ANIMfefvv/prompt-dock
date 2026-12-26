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