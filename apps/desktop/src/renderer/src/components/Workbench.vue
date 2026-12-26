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

const MODES: { id: OptimizeModeId; label: string; hint: string }[] = [
  { id: 'basic-user', label: '优化用户提示词', hint: '把你要发给 AI 的话，改写得更清晰具体' },
  { id: 'basic-system', label: '优化系统提示词', hint: '把角色设定改写成完整可执行的 system prompt' }
]

const STATUS_TEXT: Record<string, string> = {
  'new-chat': '正在新建对话…',
  sending: '正在发送给豆包…',
  generating: '豆包正在生成回复…'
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
  if (props.activeId) void window.promptdock.history.get(props.activeId).then((row) => {
    if (row) {
      current.value = row
      input.value = row.input
    }
  })
})

onUnmounted(() => {
  offEvent?.()
})

const fmtTime = (t: number): string => new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="wb">
    <!-- 左：输入与选项 -->
    <section class="pane editor">
      <div class="pane-title">输入提示词</div>
      <div class="mode-row">
        <button
          v-for="m in MODES"
          :key="m.id"
          class="mode-btn"
          :class="{ active: mode === m.id }"
          :title="m.hint"
          :disabled="isRunning"
          @click="mode = m.id; onModeChange()"
        >
          {{ m.label }}
        </button>
      </div>

      <textarea
        v-model="input"
        class="input-area"
        placeholder="把你原来的提示词贴在这里…&#10;例如：帮我写一个关于春天的小学作文"
        spellcheck="false"
      />

      <div class="options">
        <label class="opt"><input v-model="newChat" type="checkbox" @change="onToggle('newChat')" /> 每次新建对话</label>
        <label class="opt"><input v-model="deepThink" type="checkbox" @change="onToggle('deepThink')" /> 深度思考</label>
        <label class="opt"><input v-model="webSearch" type="checkbox" @change="onToggle('webSearch')" /> 联网搜索</label>
      </div>
      <div class="hint-line">
        深度思考 / 联网搜索会尝试切换豆包页面上的对应开关；若页面没找到开关，则按豆包当前默认状态执行。
      </div>

      <div class="actions">
        <button v-if="!isRunning" class="primary" :disabled="!input.trim()" @click="startOptimize">
          开始优化
        </button>
        <button v-else class="danger" @click="cancel">取消生成</button>
        <span v-if="isRunning" class="phase">{{ phaseText || '运行中…' }}</span>
      </div>
      <div v-if="errorText && !current" class="error-box">{{ errorText }}</div>
    </section>

    <!-- 右：结果 -->
    <section class="pane result">
      <div class="result-head">
        <div class="pane-title">优化结果</div>
        <button v-if="current?.output" class="ghost" @click="copyResult">{{ copied || '复制结果' }}</button>
      </div>

      <div v-if="!current" class="empty">
        <div class="empty-big">还没有结果</div>
        <div>在左边贴一段提示词，点「开始优化」。首次使用请先在右上角打开「豆包连接」并登录一次。</div>
      </div>

      <template v-else>
        <div class="meta">
          <span class="chip">{{ current.kind === 'iterate' ? '迭代' : '优化' }} · {{ modeLabel(current.mode) }}</span>
          <span class="chip" :class="'st-' + current.status">{{ current.status }}</span>
          <span class="meta-dim">{{ fmtTime(current.createdAt) }}</span>
          <span v-if="current.durationMs" class="meta-dim">{{ (current.durationMs / 1000).toFixed(1) }}s</span>
        </div>
        <div v-if="current.kind === 'iterate' && current.feedback" class="feedback-echo">
          修改意见：{{ current.feedback }}
        </div>
        <div v-if="current.status === 'error' && current.error" class="error-box">{{ current.error }}</div>
        <div v-else-if="current.status === 'cancelled'" class="warn-box">已取消（下面是取消前已生成的内容）</div>

        <pre class="output" :class="{ streaming: isRunning }">{{ current.output || (isRunning ? phaseText || '等待豆包回复…' : '（空）') }}</pre>

        <!-- 迭代 -->
        <div class="iterate">
          <div class="pane-title small">继续迭代</div>
          <div class="iterate-row">
            <input
              v-model="feedback"
              class="iter-input"
              placeholder="修改意见：例如“再短一点，去掉第 3 点，加一个示例”"
              :disabled="isRunning || !current.output"
              @keydown.enter="canIterate && startIterate()"
            />
            <button class="primary" :disabled="!canIterate || !feedback.trim()" @click="startIterate">迭代一版</button>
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
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  height: 100%;
  min-height: 0;
}

.pane {
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.pane-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-dim);
  letter-spacing: 0.4px;
  margin-bottom: 10px;
}
.pane-title.small {
  margin-bottom: 6px;
  font-size: 12px;
}

.mode-row {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.mode-btn {
  flex: 1;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-elev-2);
  color: var(--text-dim);
  cursor: pointer;
  font-size: 13px;
}
.mode-btn.active {
  color: var(--text);
  border-color: rgba(91, 140, 255, 0.7);
  background: rgba(91, 140, 255, 0.14);
}
.mode-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.input-area {
  flex: 1;
  min-height: 140px;
  resize: none;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: #0d1016;
  color: var(--text);
  padding: 12px 14px;
  font: inherit;
  line-height: 1.6;
  outline: none;
  user-select: text;
}
.input-area:focus {
  border-color: rgba(91, 140, 255, 0.6);
}

.options {
  display: flex;
  gap: 16px;
  margin-top: 10px;
  flex-wrap: wrap;
}
.opt {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-dim);
  cursor: pointer;
  font-size: 13px;
}
.hint-line {
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--text-dim);
  opacity: 0.8;
}

.actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
}
.phase {
  color: var(--text-dim);
  font-size: 13px;
}

button.primary,
button.danger,
button.ghost {
  border-radius: 10px;
  padding: 9px 16px;
  font-size: 13.5px;
  cursor: pointer;
  border: 1px solid transparent;
}
button.primary {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  color: #fff;
  font-weight: 600;
}
button.primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
button.danger {
  background: rgba(255, 92, 92, 0.14);
  border-color: rgba(255, 92, 92, 0.5);
  color: #ffb3b3;
}
button.ghost {
  background: transparent;
  border-color: var(--border);
  color: var(--text-dim);
  padding: 5px 12px;
  font-size: 12.5px;
}
button.ghost:hover {
  color: var(--text);
  border-color: rgba(91, 140, 255, 0.5);
}

.result-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  color: var(--text-dim);
  text-align: center;
  gap: 8px;
  padding: 0 30px;
}
.empty-big {
  font-size: 18px;
  color: var(--text);
  font-weight: 600;
}

.meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.chip {
  font-size: 12px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-elev-2);
}
.chip.st-done {
  color: var(--ok);
  border-color: rgba(61, 220, 151, 0.4);
}
.chip.st-running {
  color: var(--warn);
  border-color: rgba(240, 178, 74, 0.4);
}
.chip.st-error {
  color: #ff9d9d;
  border-color: rgba(255, 92, 92, 0.5);
}
.chip.st-cancelled {
  color: var(--text-dim);
}
.meta-dim {
  color: var(--text-dim);
  font-size: 12px;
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
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: #0d1016;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.65;
  user-select: text;
}
.output.streaming {
  border-color: rgba(91, 140, 255, 0.5);
  color: var(--text);
}

.iterate {
  margin-top: 12px;
}
.iterate-row {
  display: flex;
  gap: 8px;
}
.iter-input {
  flex: 1;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: #0d1016;
  color: var(--text);
  padding: 9px 12px;
  font: inherit;
  font-size: 13px;
  outline: none;
  user-select: text;
}
.iter-input:focus {
  border-color: rgba(91, 140, 255, 0.6);
}

.error-box {
  margin-top: 8px;
  padding: 9px 12px;
  border-radius: 10px;
  background: rgba(255, 92, 92, 0.1);
  border: 1px solid rgba(255, 92, 92, 0.4);
  color: #ffb3b3;
  font-size: 12.5px;
  white-space: pre-wrap;
  user-select: text;
}
.warn-box {
  margin-bottom: 8px;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(240, 178, 74, 0.1);
  border: 1px solid rgba(240, 178, 74, 0.35);
  color: var(--warn);
  font-size: 12.5px;
}
</style>