<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

const props = defineProps<{
  activeId: string | null
  settings: Record<string, unknown>
}>()

const emit = defineEmits<{
  (e: 'changed'): void
  (e: 'settings-changed', key: string, value: unknown): void
}>()

const MODES: { id: OptimizeModeId; seg: string; label: string; hint: string }[] = [
  { id: 'basic-user', seg: '用户提示词', label: '优化用户提示词', hint: '把你要发给 AI 的话，改写得更清晰具体' },
  { id: 'basic-system', seg: '系统提示词', label: '优化系统提示词', hint: '把角色设定改写成完整可执行的 system prompt' }
]

const STATUS_TEXT: Record<string, string> = {
  'new-chat': '正在新建对话…',
  sending: '正在发送给豆包…',
  generating: '豆包正在生成回复…'
}

const STATUS_CHIP: Record<HistoryStatus, { cls: string; text: string }> = {
  done: { cls: 'ok', text: '已完成' },
  running: { cls: 'warn', text: '进行中' },
  error: { cls: 'bad', text: '失败' },
  cancelled: { cls: '', text: '已取消' }
}

const mode = ref<OptimizeModeId>(props.settings['optimize.defaultMode'] === 'basic-system' ? 'basic-system' : 'basic-user')
const deepThink = ref(props.settings['optimize.deepThink'] === true)
const webSearch = ref(props.settings['optimize.webSearch'] === true)
const newChat = ref(props.settings['optimize.newChat'] !== false)

const input = ref('')
const current = ref<HistoryRow | null>(null)
const feedback = ref('')
const phaseText = ref('')
const errorText = ref('')
const copied = ref('')
const runningJob = ref<string | null>(null)

const jobHistory = new Map<string, string>()
let starting = false
let offEvent: (() => void) | null = null

const modeLabel = (id: string): string => MODES.find((m) => m.id === id)?.label ?? id
const modeHint = computed(() => MODES.find((m) => m.id === mode.value)?.hint ?? '')
const isRunning = computed(() => runningJob.value !== null)
const canIterate = computed(
  () => !!current.value && current.value.status === 'done' && current.value.output.trim().length > 0 && !isRunning.value
)

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

async function persist(key: string, value: unknown): Promise<void> {
  try {
    await window.promptdock.settings.set(key, value)
    emit('settings-changed', key, value)
  } catch (e) {
    errorText.value = msg(e)
  }
}

function onModeChange(): void {
  void persist('optimize.defaultMode', mode.value)
}
function onToggle(key: 'deepThink' | 'webSearch' | 'newChat'): void {
  if (key === 'deepThink') void persist('optimize.deepThink', deepThink.value)
  if (key === 'webSearch') void persist('optimize.webSearch', webSearch.value)
  if (key === 'newChat') void persist('optimize.newChat', newChat.value)
}

function handleEvent(ev: JobEvent): void {
  if (ev.type === 'created' && ev.history) {
    jobHistory.set(ev.jobId, ev.history.id)
    if (starting) {
      starting = false
      current.value = { ...ev.history }
      runningJob.value = ev.jobId
      phaseText.value = '正在准备…'
      errorText.value = ''
    }
    emit('changed')
    return
  }
  const hid = jobHistory.get(ev.jobId)
  const cur = current.value
  if (!cur || hid !== cur.id) {
    if (ev.type === 'done' || ev.type === 'error' || ev.type === 'cancelled') emit('changed')
    return
  }
  if (ev.type === 'status') {
    phaseText.value = STATUS_TEXT[ev.status ?? ''] ?? ''
  } else if (ev.type === 'delta') {
    cur.output += ev.delta ?? ''
  } else if (ev.type === 'done') {
    cur.output = ev.text ?? cur.output
    cur.status = 'done'
    phaseText.value = ''
    runningJob.value = null
    emit('changed')
  } else if (ev.type === 'cancelled') {
    cur.status = 'cancelled'
    phaseText.value = ''
    runningJob.value = null
    emit('changed')
  } else if (ev.type === 'error') {
    cur.status = 'error'
    cur.error = ev.message ?? '未知错误'
    errorText.value = ev.message ?? '未知错误'
    phaseText.value = ''
    runningJob.value = null
    emit('changed')
  }
}

async function startOptimize(): Promise<void> {
  const text = input.value.trim()
  if (!text) {
    errorText.value = '先在左边写一段要优化的提示词'
    return
  }
  if (runningJob.value) return
  errorText.value = ''
  starting = true
  try {
    const res = await window.promptdock.optimize.run({
      text,
      mode: mode.value,
      deepThink: deepThink.value,
      webSearch: webSearch.value,
      newChat: newChat.value
    })
    if (current.value?.id === res.historyId && !runningJob.value) runningJob.value = res.jobId
  } catch (e) {
    starting = false
    errorText.value = msg(e)
  }
}

async function startIterate(): Promise<void> {
  const cur = current.value
  const fb = feedback.value.trim()
  if (!cur || !cur.output.trim() || runningJob.value) return
  if (!fb) {
    errorText.value = '先写一句修改意见，例如“再短一点，加一个示例”'
    return
  }
  errorText.value = ''
  starting = true
  try {
    const res = await window.promptdock.optimize.iterate({
      parentId: cur.id,
      previous: cur.output,
      feedback: fb,
      mode: (cur.mode === 'basic-system' ? 'basic-system' : 'basic-user') as OptimizeModeId,
      deepThink: deepThink.value,
      webSearch: webSearch.value,
      newChat: newChat.value
    })
    feedback.value = ''
    if (current.value?.id === res.historyId && !runningJob.value) runningJob.value = res.jobId
  } catch (e) {
    starting = false
    errorText.value = msg(e)
  }
}

async function cancel(): Promise<void> {
  if (runningJob.value) await window.promptdock.optimize.cancel(runningJob.value)
}

async function copyResult(): Promise<void> {
  const text = current.value?.output ?? ''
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
  copied.value = '已复制 ✓'
  setTimeout(() => (copied.value = ''), 1600)
}

watch(
  () => props.activeId,
  async (id) => {
    if (!id) {
      current.value = null
      input.value = ''
      feedback.value = ''
      errorText.value = ''
      phaseText.value = ''
      return
    }
    if (current.value?.id === id) return
    const row = await window.promptdock.history.get(id)
    if (row) {
      current.value = row
      input.value = row.input
      feedback.value = ''
      errorText.value = row.error ?? ''
      phaseText.value = row.status === 'running' ? '该记录正在运行或上次中断' : ''
    }
  }
)

onMounted(() => {
  offEvent = window.promptdock.optimize.onEvent(handleEvent)
  if (props.activeId) {
    void window.promptdock.history.get(props.activeId).then((row) => {
      if (row) {
        current.value = row
        input.value = row.input
      }
    })
  }
})

onUnmounted(() => {
  offEvent?.()
})

const fmtTime = (t: number): string => new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="wb">
    <!-- 左：输入与选项 -->
    <section class="card pane editor">
      <div class="pane-head">
        <h2 class="pane-title">输入提示词</h2>
      </div>

      <div class="seg mode-seg">
        <button
          v-for="m in MODES"
          :key="m.id"
          :class="{ on: mode === m.id }"
          :title="m.hint"
          :disabled="isRunning"
          @click="mode = m.id; onModeChange()"
        >
          {{ m.seg }}
        </button>
      </div>
      <div class="mode-hint">{{ modeHint }}</div>

      <textarea
        v-model="input"
        class="input-area"
        placeholder="把你原来的提示词贴在这里…&#10;例如：帮我写一个关于春天的小学作文"
        spellcheck="false"
        @keydown.ctrl.enter.prevent="startOptimize"
        @keydown.meta.enter.prevent="startOptimize"
      />

      <div class="options">
        <label class="opt">
          <span>每次新建对话</span>
          <span class="switch">
            <input v-model="newChat" type="checkbox" @change="onToggle('newChat')" />
            <span class="track" />
          </span>
        </label>
        <label class="opt">
          <span>深度思考</span>
          <span class="switch">
            <input v-model="deepThink" type="checkbox" @change="onToggle('deepThink')" />
            <span class="track" />
          </span>
        </label>
        <label class="opt">
          <span>联网搜索</span>
          <span class="switch">
            <input v-model="webSearch" type="checkbox" @change="onToggle('webSearch')" />
            <span class="track" />
          </span>
        </label>
      </div>
      <div class="hint-line">深度思考 / 联网搜索会尝试切换豆包页面上的对应开关；若页面没找到开关，则按豆包当前默认状态执行。</div>

      <div class="actions">
        <button v-if="!isRunning" class="btn btn-primary" :disabled="!input.trim()" @click="startOptimize">开始优化</button>
        <button v-else class="btn btn-danger" @click="cancel">取消生成</button>
        <span v-if="isRunning" class="phase"><span class="spinner" />{{ phaseText || '运行中…' }}</span>
        <span v-else class="shortcut">Ctrl / ⌘ + Enter</span>
      </div>
      <div v-if="errorText && !current" class="error-box">{{ errorText }}</div>
    </section>

    <!-- 右：结果 -->
    <section class="card pane result">
      <div class="pane-head">
        <h2 class="pane-title">优化结果</h2>
        <button v-if="current?.output" class="btn btn-secondary btn-sm" @click="copyResult">{{ copied || '复制结果' }}</button>
      </div>

      <div v-if="!current" class="empty">
        <div class="empty-glyph" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor">
            <path d="M10.5 3.5l1.55 4.45L16.5 9.5l-4.45 1.55L10.5 15.5 8.95 11.05 4.5 9.5l4.45-1.55L10.5 3.5z" />
            <path d="M18 13.5l.85 2.15L21 16.5l-2.15.85L18 19.5l-.85-2.15L15 16.5l2.15-.85L18 13.5z" />
          </svg>
        </div>
        <div class="empty-big">还没有结果</div>
        <div class="empty-sub">在左侧贴一段提示词，点「开始优化」。<br />首次使用请先点右上角「豆包未连接」并登录一次。</div>
      </div>

      <template v-else>
        <div class="meta">
          <span class="chip accent">{{ current.kind === 'iterate' ? '迭代' : '优化' }} · {{ modeLabel(current.mode) }}</span>
          <span class="chip" :class="STATUS_CHIP[current.status]?.cls ?? ''">{{ STATUS_CHIP[current.status]?.text ?? current.status }}</span>
          <span class="meta-dim">{{ fmtTime(current.createdAt) }}</span>
          <span v-if="current.durationMs" class="meta-dim">{{ (current.durationMs / 1000).toFixed(1) }}s</span>
        </div>
        <div v-if="current.kind === 'iterate' && current.feedback" class="feedback-echo">修改意见：{{ current.feedback }}</div>
        <div v-if="current.status === 'error' && current.error" class="error-box">{{ current.error }}</div>
        <div v-else-if="current.status === 'cancelled'" class="warn-box">已取消（下面是取消前已生成的内容）</div>

        <pre class="output selectable" :class="{ streaming: isRunning }">{{ current.output || (isRunning ? phaseText || '等待豆包回复…' : '（空）') }}</pre>

        <!-- 迭代 -->
        <div class="iterate">
          <div class="iterate-label">继续迭代</div>
          <div class="iterate-row">
            <input
              v-model="feedback"
              class="iter-input"
              placeholder="修改意见：例如“再短一点，去掉第 3 点，加一个示例”"
              :disabled="isRunning || !current.output"
              @keydown.enter="canIterate && startIterate()"
            />
            <button class="btn btn-primary" :disabled="!canIterate || !feedback.trim()" @click="startIterate">迭代一版</button>
          </div>
          <div v-if="errorText && current" class="error-box">{{ errorText }}</div>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.wb {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
  height: 100%;
  min-height: 0;
}

.pane {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}

.pane-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 28px;
  margin-bottom: 12px;
}
.pane-title {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.022em;
}

/* ---------- 左：输入 ---------- */
.mode-seg {
  display: flex;
  margin-bottom: 6px;
}
.mode-seg > button {
  flex: 1;
  padding: 6px 10px;
}
.mode-hint {
  font-size: 12px;
  color: var(--text-tertiary);
  margin-bottom: 10px;
  min-height: 18px;
}

.input-area {
  flex: 1;
  min-height: 140px;
  resize: none;
  border-radius: 12px;
  border: 1.5px solid transparent;
  background: var(--bg-field);
  color: var(--text);
  padding: 12px 14px;
  font: inherit;
  font-size: 13.5px;
  line-height: 1.65;
  outline: none;
  user-select: text;
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.input-area::placeholder {
  color: var(--text-tertiary);
}
.input-area:hover {
  background: var(--bg-field-hover);
}
.input-area:focus {
  background: var(--bg-elev);
  border-color: var(--accent);
  box-shadow: 0 0 0 3.5px var(--accent-ring);
}

.options {
  display: flex;
  gap: 8px 14px;
  margin-top: 14px;
  flex-wrap: wrap;
}
.opt {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--text);
  font-size: 12.5px;
  cursor: pointer;
}
.hint-line {
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--text-tertiary);
  line-height: 1.5;
}

.actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
}
.shortcut {
  font-size: 11.5px;
  color: var(--text-tertiary);
}
.phase {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--text-dim);
  font-size: 12.5px;
}
.spinner {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 2px solid var(--bg-field-hover);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* ---------- 右：结果 ---------- */
.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 0 30px 30px;
}
.empty-glyph {
  width: 60px;
  height: 60px;
  border-radius: 18px;
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  color: var(--accent);
  margin-bottom: 6px;
}
.empty-big {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
}
.empty-sub {
  font-size: 12.5px;
  color: var(--text-dim);
  line-height: 1.6;
}

.meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.meta-dim {
  color: var(--text-tertiary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.feedback-echo {
  font-size: 12.5px;
  color: var(--text-dim);
  margin-bottom: 8px;
}

.output {
  flex: 1;
  min-height: 120px;
  overflow: auto;
  margin: 0;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg-field);
  white-space: pre-wrap;
  word-break: break-word;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.7;
}
.output.streaming {
  background: var(--accent-soft);
  color: var(--text);
}

.iterate {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.iterate-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-tertiary);
}
.iterate-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.iter-input {
  flex: 1;
  height: 36px;
  border-radius: 10px;
  border: 1.5px solid transparent;
  background: var(--bg-field);
  color: var(--text);
  padding: 0 12px;
  font: inherit;
  font-size: 13px;
  outline: none;
  user-select: text;
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.iter-input::placeholder {
  color: var(--text-tertiary);
}
.iter-input:focus {
  background: var(--bg-elev);
  border-color: var(--accent);
  box-shadow: 0 0 0 3.5px var(--accent-ring);
}
.iter-input:disabled {
  opacity: 0.55;
}
</style>