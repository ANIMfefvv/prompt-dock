<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import Workbench from './components/Workbench.vue'
import HistoryList from './components/HistoryList.vue'
import SettingsView from './components/SettingsView.vue'

const info = ref<AppInfo | null>(null)
const tab = ref<'workbench' | 'settings'>('workbench')
const history = ref<HistoryRow[]>([])
const activeId = ref<string | null>(null)
const historyLoaded = ref(false)
const settings = ref<Record<string, unknown>>({})
const settingsReady = ref(false)

const status = ref<DoubaoStatus | null>(null)
const dockOpen = ref(false)
const dockBody = ref<HTMLElement | null>(null)

let statusTimer: number | null = null
let statusBusy = false
let offOptimize: (() => void) | null = null
let resizeObs: ResizeObserver | null = null
let historyRefreshTimer: number | null = null

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

// ---------- 历史 ----------
async function refreshHistory(): Promise<void> {
  try {
    history.value = await window.promptdock.history.list({ limit: 100 })
    historyLoaded.value = true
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
    return { text: '豆包：未连接', cls: 'off', title: '点这里打开内嵌豆包网页并登录' }
  }
  if (s.loadError) {
    return { text: '豆包：加载失败', cls: 'bad', title: s.loadError }
  }
  if (!s.loaded) {
    return { text: '豆包：加载中…', cls: 'wait', title: '豆包页面正在加载' }
  }
  if (s.loggedIn) {
    return { text: '豆包：已登录', cls: 'ok', title: s.loginBy === 'input' ? '页面输入框可用' : '检测到登录 cookie' }
  }
  return {
    text: '豆包：游客态 · 点此登录',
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
  } catch (e) {
    console.error('[info]', msg(e))
  }
  try {
    settings.value = await window.promptdock.settings.getAll()
  } catch {
    settings.value = {}
  }
  settingsReady.value = true
  await refreshHistory()
  await refreshStatus()

  offOptimize = window.promptdock.optimize.onEvent((ev) => {
    if (ev.type === 'created' || ev.type === 'done' || ev.type === 'error' || ev.type === 'cancelled') {
      scheduleHistoryRefresh()
      void refreshStatus()
    }
  })

  // 每 5 秒刷一次豆包状态：任务第一次创建内嵌页面后，右上角芯片也能跟着变（未连接 → 加载中 → 已登录/游客态）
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
        <div class="logo">PD</div>
        <div class="brand-text">
          <div class="brand-name">PromptDock <span class="brand-cn">提示坞</span></div>
          <div class="brand-sub">与豆包双向互通的 Prompt 工作台</div>
        </div>
      </div>

      <nav class="tabs">
        <button class="tab" :class="{ active: tab === 'workbench' }" @click="tab = 'workbench'">工作台</button>
        <button class="tab" :class="{ active: tab === 'settings' }" @click="tab = 'settings'">设置</button>
      </nav>

      <div class="top-right">
        <button class="status-chip" :class="statusChip.cls" :title="statusChip.title" @click="toggleDock">
          <span class="dot" />
          {{ statusChip.text }}
        </button>
        <span class="version-chip">v{{ info?.version ?? '0.2.0' }} · {{ info?.phase ?? 'P1' }} {{ info?.phaseLabel ?? '核心闭环' }}</span>
      </div>
    </header>

    <main class="main-area">
      <div class="content">
        <aside v-if="tab === 'workbench'" class="sidebar">
          <div class="side-title">历史记录</div>
          <HistoryList
            :items="history"
            :active-id="activeId"
            @select="onSelectHistory"
            @remove="onRemoveHistory"
          />
          <div v-if="historyLoaded && history.length === 0" class="side-tip">每次优化 / 迭代都会自动存在本机数据库</div>
        </aside>

        <section class="stage">
          <template v-if="tab === 'workbench'">
            <Workbench
              v-if="settingsReady"
              :active-id="activeId"
              :settings="settings"
              @changed="scheduleHistoryRefresh"
            />
          </template>
          <SettingsView
            v-else
            :info="info"
            :status="status"
            :settings="settings"
            @refresh-status="refreshStatus"
          />
        </section>
      </div>

      <section v-if="dockOpen" class="dock">
        <div class="dock-head">
          <div class="dock-title">豆包连接 <span class="dock-hint">{{ dockHint }}</span></div>
          <div class="dock-actions">
            <button class="mini" @click="reloadDoubao">刷新页面</button>
            <button class="mini" @click="closeDock">收起</button>
          </div>
        </div>
        <!-- WebContentsView 会盖在这块区域上（由主进程按此元素的位置/大小摆放） -->
        <div ref="dockBody" class="dock-body" />
      </section>
    </main>

    <footer class="footer">
      <span>AGPL-3.0-only</span>
      <span>·</span>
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

.topbar {
  display: flex;
  align-items: center;
  gap: 22px;
  padding: 12px 22px;
  border-bottom: 1px solid var(--border);
  background: rgba(15, 17, 21, 0.72);
  backdrop-filter: blur(10px);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.logo {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  display: grid;
  place-items: center;
  font-weight: 800;
  letter-spacing: 0.5px;
  color: #fff;
}
.brand-name {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.25;
}
.brand-cn {
  font-weight: 500;
  color: var(--text-dim);
  margin-left: 2px;
}
.brand-sub {
  font-size: 11.5px;
  color: var(--text-dim);
}

.tabs {
  display: flex;
  gap: 4px;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 3px;
}
.tab {
  border: none;
  background: transparent;
  color: var(--text-dim);
  padding: 5px 16px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 13px;
}
.tab.active {
  background: rgba(91, 140, 255, 0.18);
  color: var(--text);
}

.top-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--text);
  cursor: pointer;
  font-size: 12.5px;
}
.status-chip .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-dim);
}
.status-chip.ok {
  border-color: rgba(61, 220, 151, 0.4);
}
.status-chip.ok .dot {
  background: var(--ok);
}
.status-chip.warn {
  border-color: rgba(240, 178, 74, 0.5);
}
.status-chip.warn .dot {
  background: var(--warn);
}
.status-chip.bad {
  border-color: rgba(255, 92, 92, 0.5);
}
.status-chip.bad .dot {
  background: #ff7b7b;
}
.status-chip.wait .dot {
  background: var(--accent);
}

.version-chip {
  font-size: 12px;
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-elev);
  color: var(--text-dim);
  white-space: nowrap;
}

.main-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 18px;
}

.content {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 14px;
}

.sidebar {
  width: 252px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 12px;
}
.side-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-dim);
  letter-spacing: 0.4px;
  margin-bottom: 8px;
}
.side-tip {
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--text-dim);
}

.stage {
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.dock {
  height: 44%;
  min-height: 260px;
  display: flex;
  flex-direction: column;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}
.dock-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elev-2);
}
.dock-title {
  font-size: 13px;
  font-weight: 600;
}
.dock-hint {
  margin-left: 10px;
  font-weight: 400;
  color: var(--text-dim);
  font-size: 12px;
}
.dock-actions {
  display: flex;
  gap: 8px;
}
.mini {
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--text-dim);
  border-radius: 8px;
  padding: 4px 12px;
  font-size: 12px;
  cursor: pointer;
}
.mini:hover {
  color: var(--text);
  border-color: rgba(91, 140, 255, 0.5);
}
.dock-body {
  flex: 1;
  background: #0d1016;
}

.footer {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 7px 22px;
  border-top: 1px solid var(--border);
  color: var(--text-dim);
  font-size: 11.5px;
}
.spacer {
  flex: 1;
}
</style>