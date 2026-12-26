<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

const status = ref<McpStatus | null>(null)
const portInput = ref('')
const showToken = ref(false)
const busy = ref(false)
const audit = ref<AuditRow[]>([])
const toast = ref('')
let toastTimer: number | null = null

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function flash(text: string): void {
  toast.value = text
  if (toastTimer !== null) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.value = ''
    toastTimer = null
  }, 2400)
}

async function refresh(): Promise<void> {
  try {
    status.value = await window.promptdock.mcp.status()
    portInput.value = String(status.value.port)
  } catch (e) {
    flash(msg(e))
  }
  await refreshAudit()
}

async function refreshAudit(): Promise<void> {
  try {
    audit.value = await window.promptdock.mcp.auditList({ limit: 40 })
  } catch {
    audit.value = []
  }
}

async function onToggleEnabled(ev: Event): Promise<void> {
  const on = (ev.target as HTMLInputElement).checked
  busy.value = true
  try {
    status.value = await window.promptdock.mcp.setEnabled(on)
    if (on && !status.value.running) flash(status.value.error || '启动失败')
    else flash(on ? `MCP 服务已开启 · ${status.value.url}` : 'MCP 服务已关闭')
  } catch (e) {
    flash(msg(e))
  } finally {
    busy.value = false
    await refresh()
  }
}

async function savePort(): Promise<void> {
  const port = Number(portInput.value)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    flash('端口必须是 1024–65535 之间的整数')
    return
  }
  busy.value = true
  try {
    status.value = await window.promptdock.mcp.setPort(port)
    if (status.value.error) flash(status.value.error)
    else flash(`端口已设为 ${status.value.port}${status.value.running ? '，服务已重启' : ''}`)
  } catch (e) {
    flash(msg(e))
  } finally {
    busy.value = false
    await refresh()
  }
}

async function restart(): Promise<void> {
  busy.value = true
  try {
    status.value = await window.promptdock.mcp.restart()
    flash(status.value.error || (status.value.running ? '服务已重启' : '服务未启用'))
  } catch (e) {
    flash(msg(e))
  } finally {
    busy.value = false
    await refresh()
  }
}

async function regenerate(): Promise<void> {
  if (!window.confirm('重新生成令牌后，所有已配置的 MCP 客户端都要更新令牌才能继续使用。确定重新生成？')) return
  busy.value = true
  try {
    status.value = await window.promptdock.mcp.regenerateToken()
    showToken.value = false
    flash('令牌已重新生成')
  } catch (e) {
    flash(msg(e))
  } finally {
    busy.value = false
  }
}

async function copy(text: string, label: string): Promise<void> {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
  flash(`已复制${label}`)
}

async function clearAudit(): Promise<void> {
  if (!window.confirm('清空全部 MCP 调用日志？（不会撤销已做的修改）')) return
  try {
    await window.promptdock.mcp.auditClear()
    await refreshAudit()
    flash('日志已清空')
  } catch (e) {
    flash(msg(e))
  }
}

async function rollback(row: AuditRow): Promise<void> {
  if (!window.confirm(`回滚「${row.tool}」这次调用？\n它会撤销这次调用对本地数据（收藏 / 模板 / 上下文 / 设置）的修改。`)) return
  busy.value = true
  try {
    const res = await window.promptdock.mcp.rollback(row.id)
    flash(res.message)
  } catch (e) {
    flash(msg(e))
  } finally {
    busy.value = false
    await refreshAudit()
  }
}

const stateChip = computed<{ cls: string; text: string }>(() => {
  const s = status.value
  if (!s) return { cls: '', text: '读取中…' }
  if (s.running) return { cls: 'ok', text: `运行中 · 127.0.0.1:${s.port}` }
  if (!s.enabled) return { cls: '', text: '已关闭' }
  if (s.error) return { cls: 'bad', text: '启动失败' }
  return { cls: '', text: '已停止' }
})

const maskedToken = computed<string>(() => {
  const t = status.value?.token ?? ''
  if (!t) return '—'
  if (showToken.value) return t
  return `${t.slice(0, 4)}${'•'.repeat(28)}${t.slice(-4)}`
})

const configSnippet = computed<string>(() => {
  const s = status.value
  if (!s) return ''
  return JSON.stringify(
    {
      mcpServers: {
        promptdock: {
          type: 'http',
          url: s.url,
          headers: { Authorization: 'Bearer <访问令牌>' }
        }
      }
    },
    null,
    2
  )
})

const configWithToken = computed<string>(() => {
  const s = status.value
  if (!s) return ''
  return JSON.stringify(
    {
      mcpServers: {
        promptdock: {
          type: 'http',
          url: s.url,
          headers: { Authorization: `Bearer ${s.token}` }
        }
      }
    },
    null,
    2
  )
})

function fmtAuditTime(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const time = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  if (d.toDateString() === now.toDateString()) return time
  return `${d.getMonth() + 1}/${d.getDate()} ${time}`
}

onMounted(() => {
  void refresh()
})

onUnmounted(() => {
  if (toastTimer !== null) window.clearTimeout(toastTimer)
})
</script>

<template>
  <div class="mcp card">
    <header class="mcp-head">
      <div class="mcp-title-row">
        <h3 class="mcp-title">MCP 服务</h3>
        <span class="chip" :class="stateChip.cls">
          <span class="dot" :class="stateChip.cls" />
          {{ stateChip.text }}
        </span>
      </div>
      <p class="mcp-desc">
        把 PromptDock 的 {{ status?.toolCount ?? 30 }} 个工具通过本地 MCP（Streamable HTTP）暴露给豆包 / Cursor / Claude Code 等任意 MCP 客户端。只监听本机 127.0.0.1，每次请求都要带令牌。
      </p>
    </header>

    <div v-if="status?.error" class="mrow">
      <div class="mkey">启动错误</div>
      <div class="mval"><div class="error-box">{{ status.error }}</div></div>
    </div>

    <div class="mrow">
      <div class="mkey">启用服务</div>
      <div class="mval row-between">
        <span class="hint">关闭后不再监听端口，已连接的客户端会连不上</span>
        <span class="switch">
          <input type="checkbox" :checked="status?.enabled ?? false" :disabled="busy" @change="onToggleEnabled" />
          <span class="track" />
        </span>
      </div>
    </div>

    <div class="mrow">
      <div class="mkey">接入地址</div>
      <div class="mval row-between">
        <code class="mono url">{{ status?.url ?? '—' }}</code>
        <button class="btn btn-tinted btn-sm" @click="copy(status?.url ?? '', '接入地址')">复制</button>
      </div>
    </div>

    <div class="mrow">
      <div class="mkey">端口</div>
      <div class="mval row-between">
        <input v-model="portInput" class="port-input mono" type="number" min="1024" max="65535" />
        <button class="btn btn-secondary btn-sm" :disabled="busy" @click="savePort">保存并重启</button>
      </div>
    </div>

    <div class="mrow">
      <div class="mkey">访问令牌</div>
      <div class="mval token-row">
        <code class="mono token-text">{{ maskedToken }}</code>
        <div class="token-btns">
          <button class="btn btn-secondary btn-sm" @click="showToken = !showToken">{{ showToken ? '隐藏' : '显示' }}</button>
          <button class="btn btn-tinted btn-sm" @click="copy(status?.token ?? '', '令牌')">复制</button>
          <button class="btn btn-secondary btn-sm" :disabled="busy" @click="regenerate">重新生成</button>
        </div>
      </div>
    </div>

    <div class="mrow">
      <div class="mkey">客户端配置</div>
      <div class="mval">
        <pre class="snippet mono selectable">{{ configSnippet }}</pre>
        <div class="btn-line">
          <button class="btn btn-tinted btn-sm" @click="copy(configWithToken, '配置（含令牌）')">复制配置（含令牌）</button>
          <button class="btn btn-secondary btn-sm" :disabled="busy" @click="restart">重启服务</button>
          <span class="hint">模板 / 收藏同时作为 MCP Resources 暴露；内置模板同时注册为 MCP Prompts</span>
        </div>
      </div>
    </div>

    <div class="audit">
      <div class="audit-head">
        <div class="mkey">调用日志</div>
        <div class="audit-actions">
          <span v-if="audit.length" class="hint">最近 {{ audit.length }} 条</span>
          <button class="btn btn-plain btn-sm" @click="refreshAudit">刷新</button>
          <button class="btn btn-plain btn-sm" :disabled="audit.length === 0" @click="clearAudit">清空</button>
        </div>
      </div>
      <div v-if="audit.length === 0" class="audit-empty">
        还没有调用。客户端连上上面的地址后，每次工具调用都会记录在这里；写操作（收藏 / 模板 / 上下文 / 设置）可以一键回滚。
      </div>
      <ul v-else class="audit-list">
        <li v-for="a in audit" :key="a.id" class="audit-item" :class="{ fail: !a.ok, rolled: a.rolledBack }">
          <span class="dot" :class="a.ok ? 'ok' : 'bad'" />
          <span class="a-tool mono">{{ a.tool }}</span>
          <span class="a-sum" :title="a.argsSummary ?? ''">{{ a.ok ? a.argsSummary || '—' : a.error || a.argsSummary || '—' }}</span>
          <span class="a-time">
            {{ fmtAuditTime(a.ts) }}<template v-if="a.durationMs !== null"> · {{ (a.durationMs / 1000).toFixed(1) }}s</template>
          </span>
          <span v-if="a.rolledBack" class="chip">已回滚</span>
          <button v-else-if="a.hasSnapshot" class="btn btn-secondary btn-sm" :disabled="busy" @click="rollback(a)">回滚</button>
        </li>
      </ul>
    </div>

    <div class="toast" :class="{ show: !!toast }">{{ toast }}</div>
  </div>
</template>

<style scoped>
.mcp {
  overflow: hidden;
}

.mcp-head {
  padding: 16px 18px 14px;
}
.mcp-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mcp-title {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.mcp-desc {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--text-dim);
  line-height: 1.6;
  max-width: 720px;
}

.mrow {
  display: flex;
  gap: 14px;
  padding: 11px 18px;
  border-top: 1px solid var(--separator);
  align-items: center;
}
.mkey {
  width: 92px;
  flex-shrink: 0;
  color: var(--text-dim);
  font-size: 13px;
}
.mval {
  flex: 1;
  min-width: 0;
  font-size: 13px;
}
.row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.hint {
  color: var(--text-tertiary);
  font-size: 12px;
}

.url {
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.port-input {
  width: 118px;
  height: 30px;
  border-radius: 8px;
  border: 1.5px solid transparent;
  background: var(--bg-field);
  color: var(--text);
  padding: 0 10px;
  outline: none;
  font-size: 12.5px;
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.port-input:focus {
  background: var(--bg-elev);
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-ring);
}

.token-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.token-text {
  flex: 1;
  min-width: 200px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--bg-field);
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.token-btns {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.snippet {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--bg-field);
  color: var(--text);
  font-size: 12px;
  line-height: 1.6;
  overflow: auto;
  white-space: pre;
}
.btn-line {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  flex-wrap: wrap;
}

.audit {
  border-top: 1px solid var(--separator);
  padding: 12px 18px 14px;
}
.audit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.audit-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}
.audit-empty {
  margin-top: 8px;
  font-size: 12.5px;
  color: var(--text-tertiary);
  line-height: 1.6;
}
.audit-list {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  max-height: 248px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.audit-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 12px;
}
.audit-item:hover {
  background: var(--bg-hover);
}
.audit-item.rolled {
  opacity: 0.6;
}
.a-tool {
  flex-shrink: 0;
  color: var(--text);
  font-weight: 600;
}
.a-sum {
  flex: 1;
  min-width: 0;
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.a-time {
  flex-shrink: 0;
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>