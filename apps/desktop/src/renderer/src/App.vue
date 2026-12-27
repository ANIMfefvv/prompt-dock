<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import Workbench from './components/Workbench.vue'
import HistoryList from './components/HistoryList.vue'
import SettingsView from './components/SettingsView.vue'

const info = ref<AppInfo | null>(null)
const tab = ref<'workbench' | 'settings'>('workbench')
const history = ref<HistoryRow[]>([])
const activeId = ref<string | null>(null)
const settings = ref<Record<string, unknown>>({})
const settingsReady = ref(false)

const status = ref<DoubaoStatus | null>(null)
const dockOpen = ref(false)
const dockBody = ref<HTMLElement | null>(null)

// 项目 / 上下文（v0.3.1）
const contexts = ref<ContextRow[]>([])
const activeContextId = ref<string | null>(null)
const projOpen = ref(false)
const newProjName = ref('')
const creatingProj = ref(false)

const activeContext = computed<ContextRow | null>(() => contexts.value.find((c) => c.id === activeContextId.value) ?? contexts.value[0] ?? null)

let statusTimer: number | null = null
let statusBusy = false
let offOptimize: (() => void) | null = null
let resizeObs: ResizeObserver | null = null
let historyRefreshTimer: number | null = null

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

// ---------- 项目 / 上下文 ----------
async function loadContexts(): Promise<void> {
  try {
    const s = await window.promptdock.contexts.list()
    contexts.value = s.contexts
    activeContextId.value = s.activeId
    if (!s.activeId && s.contexts.length) activeContextId.value = s.contexts[0].id
  } catch (e) {
    console.error('[contexts]', msg(e))
  }
}

async function switchContext(id: string): Promise<void> {
  if (id === activeContextId.value) {
    projOpen.value = false
    return
  }
  try {
    const s = await window.promptdock.contexts.switch(id)
    contexts.value = s.contexts
    activeContextId.value = s.activeId
    activeId.value = null
    projOpen.value = false
    await refreshHistory()
  } catch (e) {
    console.error('[contexts switch]', msg(e))
  }
}

async function createProject(): Promise<void> {
  const name = newProjName.value.trim()
  if (!name || creatingProj.value) return
  creatingProj.value = true
  try {
    const s = await window.promptdock.contexts.create(name)
    contexts.value = s.contexts
    activeContextId.value = s.activeId
    activeId.value = null
    newProjName.value = ''
    projOpen.value = false
    await refreshHistory()
  } catch (e) {
    window.alert(msg(e))
  } finally {
    creatingProj.value = false
  }
}

// ---------- 历史 ----------
async function refreshHistory(): Promise<void> {
  try {
    const cid = activeContextId.value
    history.value = await window.promptdock.history.list(cid ? { limit: 100, contextId: cid } : { limit: 100 })
  } catch (e) {
    console.error('[history]', msg(e))
  }
}

function scheduleHistoryRefresh(): void {
  if (historyRefreshTimer !== null) return
  historyRefreshTimer = window.setTimeout(() => {
    historyRefreshTimer = null
    void refreshHistory()
  }, 120)
}

function onSelectHistory(id: string): void {
  activeId.value = id === '' ? null : id
}

async function onRemoveHistory(id: string): Promise<void> {
  if (!window.confirm('删除这条历史记录？')) return
  try {
    await window.promptdock.history.delete(id)
    if (activeId.value === id) activeId.value = null
    await refreshHistory()
  } catch (e) {
    console.error('[history delete]', msg(e))
  }
}

function onSettingChanged(key: string, value: unknown): void {
  settings.value = { ...settings.value, [key]: value }
}

// ---------- 豆包状态 & 内嵌窗口 ----------
async function refreshStatus(): Promise<void> {
  if (statusBusy) return
  statusBusy = true
  try {
    status.value = await window.promptdock.doubao.status()
  } catch {
    /* ignore */
  } finally {
    statusBusy = false
  }
}

function rectOfDock(): Bounds | null {
  const el = dockBody.value
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width < 2 || r.height < 2) return null
  return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }
}

function pushDockBounds(): void {
  if (!dockOpen.value) return
  const b = rectOfDock()
  if (!b) return
  void window.promptdock.doubao.setBounds(b)
}

async function openDock(): Promise<void> {
  dockOpen.value = true
  await nextTick()
  const b = rectOfDock()
  if (b) {
    try {
      status.value = await window.promptdock.doubao.show(b)
    } catch (e) {
      console.error('[dock show]', msg(e))
    }
  }
}

async function closeDock(): Promise<void> {
  dockOpen.value = false
  try {
    await window.promptdock.doubao.hide()
  } catch {
    /* ignore */
  }
  void refreshStatus()
}

function toggleDock(): void {
  if (dockOpen.value) void closeDock()
  else void openDock()
}

async function reloadDoubao(): Promise<void> {
  try {
    status.value = await window.promptdock.doubao.reload()
  } catch (e) {
    console.error('[doubao reload]', msg(e))
  }
}

const statusChip = computed<{ text: string; cls: string; title: string }>(() => {
  const s = status.value
  if (!s || !s.viewCreated) {
    return { text: '豆包未连接', cls: 'off', title: '点这里打开内嵌豆包网页并登录' }
  }
  if (s.loadError) {
    return { text: '豆包加载失败', cls: 'bad', title: s.loadError }
  }
  if (!s.loaded) {
    return { text: '豆包加载中…', cls: 'accent', title: '豆包页面正在加载' }
  }
  if (s.loggedIn) {
    return { text: '豆包已登录', cls: 'ok', title: s.loginBy === 'input' ? '页面输入框可用' : '检测到登录 cookie' }
  }
  return {
    text: '豆包游客态 · 点此登录',
    cls: 'warn',
    title: '豆包网页未登录：游客也能有限对话（实测可用），登录后更稳定。点此打开内嵌豆包窗口扫码/手机号登录。'
  }
})

const dockHint = computed<string>(() => {
  const s = status.value
  if (!s || !s.loaded) return '正在加载 doubao.com …'
  if (s.loggedIn) return '已登录：可以收起此窗口，工作台会直接驱动豆包。'
  return '当前是游客态（也能对话，但次数可能受限）：建议用豆包 App 扫码或手机号登录一次，之后长期免登录。'
})

// ---------- 生命周期 ----------
watch(tab, async () => {
  await nextTick()
  pushDockBounds()
})

onMounted(async () => {
  try {
    info.value = await window.promptdock.getAppInfo()
    document.documentElement.dataset.platform = info.value.platform || ''
  } catch (e) {
    console.error('[info]', msg(e))
  }
  try {
    settings.value = await window.promptdock.settings.getAll()
  } catch {
    settings.value = {}
  }
  settingsReady.value = true
  await loadContexts()
  await refreshHistory()
  await refreshStatus()

  offOptimize = window.promptdock.optimize.onEvent((ev) => {
    if (ev.type === 'created' || ev.type === 'done' || ev.type === 'error' || ev.type === 'cancelled') {
      scheduleHistoryRefresh()
      void refreshStatus()
    }
  })

  // 每 5 秒刷一次豆包状态：任务第一次创建内嵌页面后，右上角胶囊也能跟着变（未连接 → 加载中 → 已登录/游客态）
  statusTimer = window.setInterval(() => {
    void refreshStatus()
  }, 5000)

  window.addEventListener('resize', pushDockBounds)
  if (dockBody.value) {
    resizeObs = new ResizeObserver(() => pushDockBounds())
    resizeObs.observe(dockBody.value)
  }
})

onUnmounted(() => {
  if (statusTimer !== null) window.clearInterval(statusTimer)
  if (historyRefreshTimer !== null) window.clearTimeout(historyRefreshTimer)
  offOptimize?.()
  resizeObs?.disconnect()
  window.removeEventListener('resize', pushDockBounds)
})

watch(dockOpen, async (open) => {
  await nextTick()
  resizeObs?.disconnect()
  resizeObs = null
  if (dockBody.value) {
    resizeObs = new ResizeObserver(() => pushDockBounds())
    resizeObs.observe(dockBody.value)
  }
  if (open) pushDockBounds()
})
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <div class="app-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 7l4.5 5L5 17" />
            <path d="M12.5 17H19" />
          </svg>
        </div>
        <div class="brand-text">
          <span class="brand-name">PromptDock</span>
          <span class="brand-cn">提示坞</span>
        </div>
      </div>

      <nav class="seg tabs-seg" role="tablist" aria-label="主导航">
        <button role="tab" :aria-selected="tab === 'workbench'" :class="{ on: tab === 'workbench' }" @click="tab = 'workbench'">
          工作台
        </button>
        <button role="tab" :aria-selected="tab === 'settings'" :class="{ on: tab === 'settings' }" @click="tab = 'settings'">
          设置
        </button>
      </nav>

      <div class="top-right">
        <button class="status-pill" :class="statusChip.cls" :title="statusChip.title" @click="toggleDock">
          <span class="dot" :class="statusChip.cls" />
          <span class="status-text">{{ statusChip.text }}</span>
        </button>
        <span class="ver">v{{ info?.version ?? '0.3.1' }}</span>
      </div>
    </header>

    <main class="main-area">
      <div class="content">
        <aside v-if="tab === 'workbench'" class="sidebar">
          <!-- 项目 / 上下文切换（v0.3.1） -->
          <div class="proj">
            <button class="proj-btn" :class="{ open: projOpen }" title="切换或新建项目：每个项目有自己的历史记录，模板与收藏共用" @click="projOpen = !projOpen">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
              </svg>
              <span class="proj-name">{{ activeContext?.name ?? '默认项目' }}</span>
              <svg class="proj-chev" :class="{ open: projOpen }" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            <div v-if="projOpen" class="proj-panel">
              <div class="proj-label">切换项目</div>
              <button
                v-for="c in contexts"
                :key="c.id"
                class="proj-item"
                :class="{ sel: c.id === (activeContext?.id ?? '') }"
                @click="switchContext(c.id)"
              >
                <span class="proj-item-name">{{ c.name }}</span>
                <svg v-if="c.id === (activeContext?.id ?? '')" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </button>
              <div class="proj-label new-label">新建项目</div>
              <div class="proj-new">
                <input
                  v-model="newProjName"
                  class="proj-input"
                  placeholder="如：周报 / 论文 / 小红书文案"
                  maxlength="40"
                  @keydown.enter="createProject"
                />
                <button class="btn btn-primary btn-sm" :disabled="!newProjName.trim() || creatingProj" @click="createProject">创建</button>
              </div>
              <div class="proj-note">历史记录按项目分开；模板库与收藏是共用的。</div>
            </div>
          </div>

          <div class="side-head">
            <span class="side-title">历史记录</span>
            <span v-if="history.length" class="side-count">{{ history.length }}</span>
          </div>
          <HistoryList :items="history" :active-id="activeId" @select="onSelectHistory" @remove="onRemoveHistory" />
        </aside>

        <section class="stage">
          <Workbench
            v-if="tab === 'workbench' && settingsReady"
            :active-id="activeId"
            :settings="settings"
            @changed="scheduleHistoryRefresh"
            @settings-changed="onSettingChanged"
            @open-settings="tab = 'settings'"
            @open-dock="openDock"
          />
          <SettingsView
            v-else-if="tab === 'settings'"
            :info="info"
            :status="status"
            :settings="settings"
            @refresh-status="refreshStatus"
            @settings-changed="onSettingChanged"
            @open-dock="openDock"
          />
        </section>
      </div>

      <section v-if="dockOpen" class="dock">
        <div class="dock-head">
          <div class="dock-title">
            豆包连接
            <span class="dock-hint">{{ dockHint }}</span>
          </div>
          <div class="dock-actions">
            <button class="btn btn-secondary btn-sm" @click="reloadDoubao">刷新页面</button>
            <button class="btn btn-secondary btn-sm" @click="closeDock">收起</button>
          </div>
        </div>
        <!-- WebContentsView 会盖在这块区域上（由主进程按此元素的位置/大小摆放） -->
        <div ref="dockBody" class="dock-body" />
      </section>
    </main>

    <footer class="footer">
      <span>AGPL-3.0-only</span>
      <span class="sep">·</span>
      <span>github.com/ANIMfefvv/prompt-dock</span>
      <span class="spacer" />
      <span>非官方项目，与字节跳动 / 豆包无关</span>
    </footer>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

/* ---------- 顶栏（可拖拽；Windows 右上角留给系统窗口按钮） ---------- */
.topbar {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  height: 52px;
  flex-shrink: 0;
  padding: 0 18px;
  background: var(--bg-topbar);
  backdrop-filter: saturate(180%) blur(24px);
  border-bottom: 1px solid var(--border);
  -webkit-app-region: drag;
}
:global(html[data-platform='win32']) .topbar {
  padding-right: 152px;
}
:global(html[data-platform='darwin']) .topbar {
  padding-left: 86px;
}
.topbar button {
  -webkit-app-region: no-drag;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}
.app-icon {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(180deg, #42a5ff 0%, #0071e3 100%);
  box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.35), 0 1px 3px rgba(0, 113, 227, 0.35);
  flex-shrink: 0;
}
.brand-text {
  display: flex;
  align-items: baseline;
  gap: 5px;
  white-space: nowrap;
}
.brand-name {
  font-size: 14.5px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.brand-cn {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-tertiary);
}

.tabs-seg > button {
  padding: 5px 22px;
}

.top-right {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--text);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  transition: border-color 0.15s ease, background 0.15s ease;
  white-space: nowrap;
}
.status-pill:hover {
  border-color: var(--border-strong);
}
.status-pill.accent .dot {
  animation: pulse 1.1s ease-in-out infinite;
}
@keyframes pulse {
  50% {
    opacity: 0.3;
  }
}
.ver {
  font-size: 12px;
  color: var(--text-tertiary);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* ---------- 主体 ---------- */
.main-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 18px 12px;
}
.content {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
}

.sidebar {
  width: 264px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--bg-sidebar);
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  padding: 14px 12px 12px;
  backdrop-filter: blur(20px);
}
.side-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 10px;
}

/* ---------- 项目 / 上下文 ---------- */
.proj {
  margin-bottom: 10px;
  flex-shrink: 0;
}
.proj-btn {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.proj-btn:hover,
.proj-btn.open {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.proj-name {
  flex: 1;
  min-width: 0;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.proj-chev {
  color: var(--text-tertiary);
  transition: transform 0.15s ease;
  flex-shrink: 0;
}
.proj-chev.open {
  transform: rotate(180deg);
}
.proj-panel {
  margin-top: 6px;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.proj-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-tertiary);
  padding: 2px 6px 4px;
  letter-spacing: 0.02em;
}
.proj-label.new-label {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--separator);
}
.proj-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  border: none;
  background: transparent;
  border-radius: 8px;
  color: var(--text);
  font-size: 12.5px;
  cursor: pointer;
  text-align: left;
}
.proj-item:hover {
  background: var(--bg-hover);
}
.proj-item.sel {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}
.proj-item-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.proj-new {
  display: flex;
  gap: 6px;
  align-items: center;
}
.proj-input {
  flex: 1;
  min-width: 0;
  height: 30px;
  border-radius: 8px;
  border: 1.5px solid transparent;
  background: var(--bg-field);
  color: var(--text);
  padding: 0 9px;
  font: inherit;
  font-size: 12.5px;
  outline: none;
  user-select: text;
}
.proj-input:focus {
  border-color: var(--accent);
  background: var(--bg-elev);
}
.proj-note {
  font-size: 11px;
  color: var(--text-tertiary);
  line-height: 1.5;
  padding: 6px 4px 0;
}
.side-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-tertiary);
  letter-spacing: 0.02em;
}
.side-count {
  font-size: 11.5px;
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
}

.stage {
  flex: 1;
  min-width: 0;
  min-height: 0;
}

/* ---------- 豆包连接面板 ---------- */
.dock {
  height: 44%;
  min-height: 260px;
  display: flex;
  flex-direction: column;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}
.dock-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.dock-title {
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}
.dock-hint {
  font-weight: 400;
  color: var(--text-dim);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dock-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}
.dock-body {
  flex: 1;
  background: #ffffff;
}

/* ---------- 页脚 ---------- */
.footer {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 22px 10px;
  color: var(--text-tertiary);
  font-size: 11.5px;
  flex-shrink: 0;
}
.sep {
  opacity: 0.6;
}
.spacer {
  flex: 1;
}
</style>