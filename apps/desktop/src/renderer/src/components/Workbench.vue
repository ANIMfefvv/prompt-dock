<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { fillTemplate } from '@promptdock/core'

const props = defineProps<{
  activeId: string | null
  settings: Record<string, unknown>
}>()

const emit = defineEmits<{
  (e: 'changed'): void
  (e: 'settings-changed', key: string, value: unknown): void
  (e: 'open-settings'): void
  (e: 'open-dock'): void
}>()

// ---------- 静态配置 ----------

const MODES: { id: OptimizeModeId; seg: string; label: string; hint: string }[] = [
  { id: 'basic-user', seg: '用户提示词', label: '优化用户提示词', hint: '把你要发给 AI 的话，改写得更清晰具体' },
  { id: 'basic-system', seg: '系统提示词', label: '优化系统提示词', hint: '把角色设定改写成完整可执行的 system prompt' }
]

interface Feature {
  id: string
  title: string
  desc: string
  icon: string
  kind?: TaskKindId
  mode?: OptimizeModeId
  action?: 'iterate'
}

const FEATURES: Feature[] = [
  { id: 'optimize-user', title: '优化提示词', desc: '把一句话改得更清晰、具体、可用', icon: 'wand', kind: 'optimize', mode: 'basic-user' },
  { id: 'optimize-system', title: '系统提示词', desc: '把角色设定写成完整的系统指令', icon: 'cpu', kind: 'optimize', mode: 'basic-system' },
  { id: 'iterate', title: '迭代优化', desc: '按修改意见再改一版', icon: 'loop', action: 'iterate' },
  { id: 'evaluate', title: '评测打分', desc: '打分并列出改进建议', icon: 'gauge', kind: 'evaluate' },
  { id: 'compare', title: '对比两版', desc: 'A / B 两版逐维度比高下', icon: 'columns', kind: 'compare' },
  { id: 'extract-variables', title: '提取变量', desc: '抽成 {{变量}} 可复用模板', icon: 'braces', kind: 'extract-variables' },
  { id: 'image-prompt', title: '图像提示词', desc: '扩成文生图提示词', icon: 'image', kind: 'image-prompt' },
  { id: 'video-prompt', title: '视频提示词', desc: '扩成带镜头的视频提示词', icon: 'film', kind: 'video-prompt' }
]

const ICONS: Record<string, string> = {
  wand: 'M4 20l9-9M14 5l1.2 2.8L18 9l-2.8 1.2L14 13l-1.2-2.8L10 9l2.8-1.2L14 5zM19 14l.7 1.5 1.5.7-1.5.7-.7 1.5-.7-1.5-1.5-.7 1.5-.7.7-1.5z',
  cpu: 'M7 7h10v10H7zM9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3',
  loop: 'M4 11a7 7 0 0 1 12-4.9L19 9M20 13a7 7 0 0 1-12 4.9L5 15M19 4v5h-5M5 20v-5h5',
  gauge: 'M4 16a8 8 0 1 1 16 0M12 16l3.5-5M6 16h1M17 16h1M12 6.5v1',
  columns: 'M4 5h7v14H4zM13 5h7v14h-7z',
  braces: 'M8.5 4c-2 0-2.5 1-2.5 2.6v1.9c0 1.2-.6 1.9-2 2.5 1.4.6 2 1.3 2 2.5v1.9c0 1.6.5 2.6 2.5 2.6M15.5 4c2 0 2.5 1 2.5 2.6v1.9c0 1.2.6 1.9 2 2.5-1.4.6-2 1.3-2 2.5v1.9c0 1.6-.5 2.6-2.5 2.6',
  image: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 18M9 8.5h.01',
  film: 'M4 5.5h16v13H4zM8 5.5v13M16 5.5v13M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4'
}

const EXAMPLES: string[] = [
  '帮我写一封给客户的道歉邮件',
  '把这段周报改得更简洁有力',
  '给小学三年级学生解释什么是光合作用',
  '给新品咖啡写 3 条小红书文案',
  '制定一份 7 天入门 Python 的学习计划'
]

const KIND_LABEL: Record<string, string> = {
  optimize: '优化',
  iterate: '迭代',
  evaluate: '评测',
  rewrite: '按评测改写',
  compare: '对比',
  'extract-variables': '提取变量',
  'image-prompt': '图像提示词',
  'video-prompt': '视频提示词'
}

const PRIMARY_LABEL: Record<TaskKindId, string> = {
  optimize: '开始优化',
  iterate: '迭代一版',
  evaluate: '开始评测',
  rewrite: '按评测改写',
  compare: '开始对比',
  'extract-variables': '提取变量',
  'image-prompt': '生成图像提示词',
  'video-prompt': '生成视频提示词'
}

const STATUS_TEXT: Record<string, string> = {
  'new-chat': '正在准备对话…',
  sending: '正在发送…',
  generating: '正在生成回复…'
}

const STATUS_CHIP: Record<HistoryStatus, { cls: string; text: string }> = {
  done: { cls: 'ok', text: '已完成' },
  running: { cls: 'warn', text: '进行中' },
  error: { cls: 'bad', text: '失败' },
  cancelled: { cls: '', text: '已取消' }
}

const REASONING_OPTIONS: { id: ReasoningLevelId; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'low', label: '低' },
  { id: 'medium', label: '中' },
  { id: 'high', label: '高' }
]

// ---------- 状态 ----------

const activeFeature = ref<string>('optimize-user')
const kind = ref<TaskKindId>('optimize')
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
const toast = ref('')
const runningJob = ref<string | null>(null)

const inputEl = ref<HTMLTextAreaElement | null>(null)
const iterEl = ref<HTMLInputElement | null>(null)

// 模型中心
const modelsOv = ref<ModelsOverview | null>(null)
const modelOpen = ref(false)
const modelBusy = ref<string>('')
const modelErr = ref('')

// 模板 / 收藏
const templates = ref<TemplateRow[]>([])
const favorites = ref<FavoriteRow[]>([])
const libTab = ref<'templates' | 'favorites'>('templates')
const libQuery = ref('')
const libOpen = ref(true)

// 变量填写弹窗
const varDialog = ref<{ name: string; content: string; mode: string; variables: string[] } | null>(null)
const varValues = ref<Record<string, string>>({})

const jobHistory = new Map<string, string>()
let starting = false
let offEvent: (() => void) | null = null
let toastTimer: number | null = null

// ---------- 计算属性 ----------

const modeHint = computed(() => MODES.find((m) => m.id === mode.value)?.hint ?? '')
const isRunning = computed(() => runningJob.value !== null)
const canIterate = computed(
  () => !!current.value && current.value.status === 'done' && current.value.output.trim().length > 0 && !isRunning.value
)
const showModeSeg = computed(() => ['optimize', 'iterate', 'evaluate', 'rewrite', 'compare'].includes(kind.value))

const editorTitle = computed<string>(() => {
  switch (kind.value) {
    case 'evaluate':
      return '待评测的提示词'
    case 'rewrite':
      return '待改写的原文'
    case 'compare':
      return 'A 版（右侧结果会作为 B 版）'
    case 'extract-variables':
      return '要提取变量的提示词'
    case 'image-prompt':
      return '画面描述'
    case 'video-prompt':
      return '视频内容描述'
    default:
      return mode.value === 'basic-system' ? '输入系统提示词' : '输入提示词'
  }
})

const editorHint = computed<string>(() => {
  switch (kind.value) {
    case 'evaluate':
      return '给这段提示词打分（清晰度 / 具体性 / 约束 / 输出格式…），并列出问题与可直接执行的改进建议。'
    case 'rewrite':
      return '根据评测意见把原文改写一版。'
    case 'compare':
      return '把 A 版贴在这里，点「开始对比」与右侧当前结果（B 版）逐维度比较。'
    case 'extract-variables':
      return '找出每次使用都可能要替换的部分，改写成 {{变量}} 模板并说明每个变量。'
    case 'image-prompt':
      return '用一句话描述画面，扩写成「主体 → 环境 → 光线 → 构图 → 风格」的文生图提示词（含精简英文版）。'
    case 'video-prompt':
      return '描述视频内容，改写成按镜头顺序、带景别 / 运镜 / 光线的文生视频提示词。'
    default:
      return modeHint.value
  }
})

const placeholder = computed<string>(() => {
  switch (kind.value) {
    case 'evaluate':
      return '把要评测的提示词贴在这里…'
    case 'compare':
      return '把 A 版贴在这里；右侧当前结果会作为 B 版…'
    case 'extract-variables':
      return '贴一段提示词，例如：帮我写一篇关于春天的 800 字作文…'
    case 'image-prompt':
      return '例如：清晨的西湖边，一位老人打太极，薄雾，金色逆光…'
    case 'video-prompt':
      return '例如：咖啡师把拉好的拿铁端给客人，温暖午后，慢动作…'
    default:
      return '把你原来的提示词贴在这里…\n例如：帮我写一个关于春天的小学作文'
  }
})

const primaryLabel = computed(() => PRIMARY_LABEL[kind.value])
const hasResult = computed(() => !!current.value)

const modelLabel = computed(() => {
  const o = modelsOv.value
  if (!o) return '选择模型'
  return o.selectedName || '选择模型'
})

const apiGroups = computed<{ providerId: string; providerName: string; items: ApiModelOption[] }[]>(() => {
  const out: { providerId: string; providerName: string; items: ApiModelOption[] }[] = []
  for (const m of modelsOv.value?.apiModels ?? []) {
    let g = out.find((x) => x.providerId === m.providerId)
    if (!g) {
      g = { providerId: m.providerId, providerName: m.providerName, items: [] }
      out.push(g)
    }
    g.items.push(m)
  }
  return out
})

const filteredTemplates = computed<TemplateRow[]>(() => {
  const q = libQuery.value.trim().toLowerCase()
  if (!q) return templates.value
  return templates.value.filter((t) =>
    [t.name, t.category, t.description, t.content].some((s) => (s || '').toLowerCase().includes(q))
  )
})

const filteredFavorites = computed<FavoriteRow[]>(() => {
  const q = libQuery.value.trim().toLowerCase()
  if (!q) return favorites.value
  return favorites.value.filter((f) => [f.title, f.content, f.category || ''].some((s) => s.toLowerCase().includes(q)))
})

const displayOutput = computed<string>(() => {
  const raw = current.value?.output ?? ''
  const k = current.value?.kind
  if (raw && k && ['evaluate', 'compare', 'extract-variables'].includes(k)) {
    const pretty = tryPrettyJson(raw)
    if (pretty) return pretty
  }
  return raw
})

// ---------- 小工具 ----------

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function showToast(text: string): void {
  toast.value = text
  if (toastTimer !== null) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.value = ''
    toastTimer = null
  }, 2000)
}

function tryPrettyJson(raw: string): string | null {
  const s = raw.trim()
  const tryParse = (cand: string): string | null => {
    try {
      return JSON.stringify(JSON.parse(cand), null, 2)
    } catch {
      return null
    }
  }
  const direct = tryParse(s)
  if (direct) return direct
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence && fence[1]) {
    const v = tryParse(fence[1].trim())
    if (v) return v
  }
  const starts = [s.indexOf('{'), s.indexOf('[')].filter((i) => i >= 0)
  if (starts.length) {
    const start = Math.min(...starts)
    const open = s[start]
    const close = open === '{' ? '}' : ']'
    const end = s.lastIndexOf(close)
    if (end > start) return tryParse(s.slice(start, end + 1))
  }
  return null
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
  if (kind.value === 'optimize') activeFeature.value = mode.value === 'basic-system' ? 'optimize-system' : 'optimize-user'
}
function onToggle(key: 'deepThink' | 'webSearch' | 'newChat'): void {
  if (key === 'deepThink') void persist('optimize.deepThink', deepThink.value)
  if (key === 'webSearch') void persist('optimize.webSearch', webSearch.value)
  if (key === 'newChat') void persist('optimize.newChat', newChat.value)
}

// ---------- 任务事件 ----------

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

/** 选了具体的豆包账号模型（不是默认「自动」）时，切模型要在内嵌豆包页里做真实点击：先把豆包窗口展开再发任务 */
async function ensureDoubaoVisible(): Promise<void> {
  const o = modelsOv.value
  if (o && o.selectedProvider === 'doubao' && !o.selected.startsWith('doubao:~')) {
    emit('open-dock')
    await new Promise((r) => setTimeout(r, 1300))
  }
}

async function startTask(k: TaskKindId, text: string, extra?: { feedback?: string }): Promise<void> {
  if (runningJob.value) return
  errorText.value = ''
  starting = true
  try {
    await ensureDoubaoVisible()
    const res = await window.promptdock.optimize.task({
      kind: k,
      text,
      feedback: extra?.feedback,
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

async function runPrimary(): Promise<void> {
  const text = input.value.trim()
  if (!text) {
    errorText.value = '先在左边写一段要处理的提示词'
    inputEl.value?.focus()
    return
  }
  if (kind.value === 'iterate') {
    const fb = feedback.value.trim()
    if (!canIterate.value) {
      errorText.value = '迭代需要一个已完成的结果：先点「开始优化」得到右侧结果，再在结果下方写修改意见'
      return
    }
    if (!fb) {
      errorText.value = '先在右侧结果下方的输入框里写一句修改意见，再点「迭代一版」'
      iterEl.value?.focus()
      return
    }
    await startIterate()
    return
  }
  if (kind.value === 'compare') {
    if (!current.value?.output.trim()) {
      errorText.value = '对比需要右侧已有一版结果（B 版）：先做一次优化，再回来点「开始对比」'
      return
    }
    await startTask('compare', text, { feedback: current.value.output })
    return
  }
  await startTask(kind.value, text)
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
    await ensureDoubaoVisible()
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

async function rewriteFromEvaluation(): Promise<void> {
  const cur = current.value
  if (!cur || !cur.output.trim() || runningJob.value) return
  const text = (input.value.trim() || cur.input).trim()
  if (!text) {
    errorText.value = '需要原文才能按评测改写：请把原文贴到左侧文本框'
    return
  }
  kind.value = 'rewrite'
  await startTask('rewrite', text, { feedback: cur.output })
}

async function cancel(): Promise<void> {
  if (runningJob.value) await window.promptdock.optimize.cancel(runningJob.value)
}

// ---------- 功能入口卡片 ----------

function focusIterate(): void {
  void nextTick(() => {
    iterEl.value?.focus()
    iterEl.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  })
  showToast('在右侧结果下方填写修改意见，再点「迭代一版」')
}

async function onFeature(f: Feature): Promise<void> {
  if (isRunning.value) {
    showToast('正在生成中，等这一版结束再切换')
    return
  }
  if (f.action === 'iterate') {
    activeFeature.value = f.id
    kind.value = 'iterate'
    if (current.value?.output.trim()) {
      focusIterate()
    } else {
      errorText.value = ''
      showToast('先在左侧做一次优化，右侧有结果后就能迭代')
      inputEl.value?.focus()
    }
    return
  }
  if (!f.kind) return
  activeFeature.value = f.id
  kind.value = f.kind
  if (f.mode) mode.value = f.mode
  errorText.value = ''
  if (f.kind === 'compare' && !current.value?.output.trim()) {
    showToast('对比需要右侧先有一版结果：先做一次优化，再回来点「对比两版」')
    return
  }
  if (input.value.trim()) {
    await runPrimary()
  } else {
    inputEl.value?.focus()
  }
}

function useExample(ex: string): void {
  input.value = ex
  errorText.value = ''
  inputEl.value?.focus()
}

// ---------- 复制 / 收藏 / 存为模板 ----------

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

async function addFavorite(): Promise<void> {
  const cur = current.value
  if (!cur || !cur.output.trim()) return
  try {
    await window.promptdock.favorites.add({
      title: (cur.input || KIND_LABEL[cur.kind] || '收藏').replace(/\s+/g, ' ').trim().slice(0, 36),
      content: cur.output,
      mode: cur.mode
    })
    favorites.value = await window.promptdock.favorites.list({ limit: 100 })
    showToast('已收藏到「我的收藏」')
  } catch (e) {
    errorText.value = msg(e)
  }
}

async function saveAsTemplate(): Promise<void> {
  const cur = current.value
  if (!cur || !cur.output.trim()) return
  try {
    const base = (cur.input || cur.output).replace(/\s+/g, ' ').trim().slice(0, 18)
    await window.promptdock.templates.save({
      name: `${base || '我的模板'}${KIND_LABEL[cur.kind] && cur.kind !== 'optimize' ? ' · ' + KIND_LABEL[cur.kind] : ''}`,
      content: cur.output,
      mode: cur.mode,
      category: '我的模板',
      description: '由优化结果另存'
    })
    templates.value = await window.promptdock.templates.list()
    showToast('已另存到「模板库 · 我的模板」')
  } catch (e) {
    errorText.value = msg(e)
  }
}

// ---------- 模板库 / 收藏 ----------

async function loadLib(): Promise<void> {
  try {
    const [t, f] = await Promise.all([window.promptdock.templates.list(), window.promptdock.favorites.list({ limit: 100 })])
    templates.value = t
    favorites.value = f
  } catch (e) {
    console.error('[lib]', msg(e))
  }
}

function fillText(text: string, tplMode?: string): void {
  input.value = text
  if (tplMode === 'basic-system' || tplMode === 'basic-user') mode.value = tplMode
  kind.value = 'optimize'
  activeFeature.value = mode.value === 'basic-system' ? 'optimize-system' : 'optimize-user'
  errorText.value = ''
  inputEl.value?.focus()
}

function applyTemplate(t: TemplateRow): void {
  if (t.variables && t.variables.length > 0) {
    varDialog.value = { name: t.name, content: t.content, mode: t.mode, variables: t.variables }
    varValues.value = Object.fromEntries(t.variables.map((v) => [v, '']))
    return
  }
  fillText(t.content, t.mode)
  showToast(`已填入模板「${t.name}」`)
}

function applyFavorite(f: FavoriteRow): void {
  fillText(f.content)
  showToast(`已填入收藏「${f.title}」`)
}

function confirmVars(): void {
  const d = varDialog.value
  if (!d) return
  const filled = fillTemplate(d.content, varValues.value)
  fillText(filled.text, d.mode)
  varDialog.value = null
  showToast(`已填入模板「${d.name}」`)
}

async function removeFavorite(id: string): Promise<void> {
  try {
    await window.promptdock.favorites.delete(id)
    favorites.value = await window.promptdock.favorites.list({ limit: 100 })
  } catch (e) {
    errorText.value = msg(e)
  }
}

async function removeTemplate(id: string): Promise<void> {
  try {
    const r = await window.promptdock.templates.delete(id)
    if (!r.ok && r.reason === 'builtin') showToast('内置模板不可删除')
    templates.value = await window.promptdock.templates.list()
  } catch (e) {
    errorText.value = msg(e)
  }
}

function setLibTab(t: 'templates' | 'favorites'): void {
  libTab.value = t
  libOpen.value = true
}

// ---------- 模型中心 ----------

async function loadOverview(): Promise<void> {
  try {
    modelsOv.value = await window.promptdock.models.overview()
  } catch (e) {
    modelErr.value = msg(e)
  }
}

function toggleModelPop(): void {
  modelOpen.value = !modelOpen.value
  modelErr.value = ''
  if (modelOpen.value) void loadOverview()
}

async function selectModel(id: string): Promise<void> {
  try {
    modelsOv.value = await window.promptdock.models.select(id)
    modelOpen.value = false
    modelErr.value = ''
    showToast(`已切换模型：${modelsOv.value.selectedName}`)
  } catch (e) {
    modelErr.value = msg(e)
  }
}

async function setReasoning(level: ReasoningLevelId): Promise<void> {
  try {
    modelsOv.value = await window.promptdock.models.setReasoning(level)
  } catch (e) {
    modelErr.value = msg(e)
  }
}

async function refreshDoubaoModels(): Promise<void> {
  if (modelBusy.value) return
  modelBusy.value = 'doubao'
  modelErr.value = ''
  try {
    // 读取模型菜单需要在内嵌豆包页里做真实点击——页面被隐藏时点击不会生效，
    // 所以先让 App 把豆包窗口（dock）展开，等它显示出来再读。
    emit('open-dock')
    await new Promise((r) => setTimeout(r, 1300))
    modelsOv.value = await window.promptdock.models.refreshDoubao()
    showToast(`已读取 ${modelsOv.value.doubao.models.length} 个豆包模型`)
  } catch (e) {
    modelErr.value = msg(e)
  } finally {
    modelBusy.value = ''
  }
}

function goSettings(): void {
  modelOpen.value = false
  emit('open-settings')
}

// ---------- 历史回放 ----------

watch(
  () => props.activeId,
  async (id) => {
    if (!id) {
      current.value = null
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
      feedback.value = row.feedback ?? ''
      kind.value = row.kind
      mode.value = row.mode === 'basic-system' ? 'basic-system' : 'basic-user'
      activeFeature.value = row.kind === 'optimize' && row.mode === 'basic-system' ? 'optimize-system' : row.kind === 'optimize' ? 'optimize-user' : ''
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
        feedback.value = row.feedback ?? ''
        kind.value = row.kind
        mode.value = row.mode === 'basic-system' ? 'basic-system' : 'basic-user'
      }
    })
  }
  void loadOverview()
  void loadLib()
})

onUnmounted(() => {
  offEvent?.()
  if (toastTimer !== null) window.clearTimeout(toastTimer)
})

const fmtTime = (t: number): string => new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
const kindLabel = (k: string): string => KIND_LABEL[k] ?? k
</script>

<template>
  <div class="wb-shell">
    <div class="wb-main">
      <!-- 常用功能入口（C） -->
      <section class="features" :class="{ compact: hasResult }">
        <div class="features-head">
          <span class="features-title">常用功能</span>
          <span class="features-sub">点一个入口就开始；也可以在下面的输入框里直接贴提示词</span>
        </div>
        <div class="feature-grid">
          <button
            v-for="f in FEATURES"
            :key="f.id"
            class="feat-card"
            :class="{ on: activeFeature === f.id }"
            :title="f.desc"
            @click="onFeature(f)"
          >
            <span class="feat-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <path :d="ICONS[f.icon]" />
              </svg>
            </span>
            <span class="feat-text">
              <span class="feat-name">{{ f.title }}</span>
              <span class="feat-desc">{{ f.desc }}</span>
            </span>
          </button>
        </div>
      </section>

      <!-- 主编辑区：左输入 / 右结果 -->
      <div class="wb">
        <section class="card pane editor">
          <div class="pane-head">
            <h2 class="pane-title">{{ editorTitle }}</h2>
            <div v-if="showModeSeg" class="seg mode-seg">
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
          </div>
          <div class="mode-hint">{{ editorHint }}</div>

          <textarea
            ref="inputEl"
            v-model="input"
            class="input-area"
            :placeholder="placeholder"
            spellcheck="false"
            @keydown.ctrl.enter.prevent="runPrimary"
            @keydown.meta.enter.prevent="runPrimary"
            @input="errorText = ''"
          />

          <!-- 示例提示词（E） -->
          <div class="examples">
            <span class="ex-label">试试</span>
            <button v-for="ex in EXAMPLES" :key="ex" class="ex-chip" @click="useExample(ex)">{{ ex }}</button>
          </div>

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

          <!-- 模型选择条（A） + 主按钮 -->
          <div class="run-row">
            <div class="model-anchor">
              <button class="model-bar" :class="{ open: modelOpen }" :disabled="isRunning" @click="toggleModelPop">
                <span class="dot" :class="modelsOv?.selectedProvider === 'api' ? 'accent' : 'ok'" />
                <span class="model-cap">模型</span>
                <span class="model-name">{{ modelLabel }}</span>
                <span v-if="modelsOv?.selectedTag" class="model-tag">{{ modelsOv.selectedTag }}</span>
                <svg class="chev" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>

              <div v-if="modelOpen" class="pop-backdrop" @click="modelOpen = false" />
              <div v-if="modelOpen" class="model-pop card">
                <div class="pop-head">
                  <span>选择模型</span>
                  <button class="icon-btn" title="关闭" @click="modelOpen = false">
                    <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>

                <div class="pop-scroll">
                  <!-- 豆包账号 -->
                  <div class="pop-sec-head">
                    <span class="pop-sec-title">豆包账号</span>
                    <span class="pop-sec-note">消耗豆包个人账号额度 · 免 API Key</span>
                  </div>
                  <div v-if="modelBusy === 'doubao'" class="pop-loading"><span class="spinner" />正在读取豆包模型菜单…</div>
                  <div v-else-if="modelsOv && modelsOv.doubao.models.length" class="pop-list">
                    <button
                      v-for="m in modelsOv.doubao.models"
                      :key="m.id"
                      class="pop-item"
                      :class="{ sel: modelsOv.selected === m.id }"
                      @click="selectModel(m.id)"
                    >
                      <span class="pop-item-name">{{ m.name }}</span>
                      <span v-if="m.tag" class="pop-item-tag">{{ m.tag }}</span>
                      <svg v-if="modelsOv.selected === m.id" class="tick" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    </button>
                  </div>
                  <div v-else class="pop-empty">
                    还没有读取到豆包模型菜单（工作模式）。
                    <button class="btn btn-tinted btn-sm" :disabled="modelBusy === 'doubao'" @click="refreshDoubaoModels">读取豆包模型列表</button>
                  </div>
                  <div class="pop-foot">
                    <div class="reason-row">
                      <span class="reason-label">推理强度</span>
                      <div class="seg reason-seg">
                        <button
                          v-for="r in REASONING_OPTIONS"
                          :key="r.id"
                          :class="{ on: (modelsOv?.reasoning ?? 'auto') === r.id }"
                          @click="setReasoning(r.id)"
                        >
                          {{ r.label }}
                        </button>
                      </div>
                    </div>
                    <button class="btn btn-plain btn-sm" :disabled="modelBusy === 'doubao'" @click="refreshDoubaoModels">
                      {{ modelBusy === 'doubao' ? '读取中…' : '↻ 刷新豆包模型' }}
                    </button>
                  </div>

                  <!-- API 模型 -->
                  <div class="pop-sec-head">
                    <span class="pop-sec-title">API 模型</span>
                    <span class="pop-sec-note">各服务商接口，自行填 Key</span>
                  </div>
                  <template v-if="apiGroups.length">
                    <div v-for="g in apiGroups" :key="g.providerId" class="pop-group">
                      <div class="pop-group-name">{{ g.providerName }}</div>
                      <div class="pop-list">
                        <button
                          v-for="m in g.items"
                          :key="m.id"
                          class="pop-item"
                          :class="{ sel: modelsOv?.selected === m.id }"
                          @click="selectModel(m.id)"
                        >
                          <span class="pop-item-name">{{ m.model }}</span>
                          <svg v-if="modelsOv?.selected === m.id" class="tick" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M5 12.5l4.5 4.5L19 7.5" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </template>
                  <div v-else class="pop-empty">
                    还没有接入 API 模型。
                    <button class="btn btn-tinted btn-sm" @click="goSettings">去设置里接入 →</button>
                  </div>
                  <div v-if="modelErr" class="error-box pop-err">{{ modelErr }}</div>
                </div>
              </div>
            </div>

            <span class="run-spacer" />
            <span v-if="!isRunning && kind !== 'iterate'" class="shortcut">Ctrl / ⌘ + Enter</span>
            <button v-if="!isRunning" class="btn btn-primary run-btn" :disabled="!input.trim()" @click="runPrimary">
              {{ primaryLabel }}
            </button>
            <button v-else class="btn btn-danger" @click="cancel">取消生成</button>
          </div>
          <div v-if="isRunning" class="phase"><span class="spinner" />{{ phaseText || '运行中…' }}</div>
          <div v-if="errorText && !current" class="error-box">{{ errorText }}</div>
        </section>

        <!-- 右：结果 -->
        <section class="card pane result">
          <div class="pane-head">
            <h2 class="pane-title">结果</h2>
            <div v-if="current?.output" class="result-actions">
              <button class="btn btn-secondary btn-sm" @click="copyResult">{{ copied || '复制' }}</button>
              <button class="btn btn-secondary btn-sm" title="收藏这段结果" @click="addFavorite">☆ 收藏</button>
              <button class="btn btn-secondary btn-sm" title="另存为模板" @click="saveAsTemplate">存为模板</button>
            </div>
          </div>

          <div v-if="!current" class="empty">
            <div class="empty-glyph" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor">
                <path d="M10.5 3.5l1.55 4.45L16.5 9.5l-4.45 1.55L10.5 15.5 8.95 11.05 4.5 9.5l4.45-1.55L10.5 3.5z" />
                <path d="M18 13.5l.85 2.15L21 16.5l-2.15.85L18 19.5l-.85-2.15L15 16.5l2.15-.85L18 13.5z" />
              </svg>
            </div>
            <div class="empty-big">结果会出现在这里</div>
            <div class="empty-sub">
              左侧写好提示词，点「{{ primaryLabel }}」，或点上面任意一个功能入口。<br />
              模型条在输入框底部，可切换豆包账号模型或 API 模型。
            </div>
          </div>

          <template v-else>
            <div class="meta">
              <span class="chip accent">{{ current.kind === 'iterate' ? '迭代' : kindLabel(current.kind) }}</span>
              <span v-if="current.mode === 'basic-system' && current.kind === 'optimize'" class="chip">系统提示词</span>
              <span class="chip" :class="STATUS_CHIP[current.status]?.cls ?? ''">{{ STATUS_CHIP[current.status]?.text ?? current.status }}</span>
              <span v-if="current.model" class="chip model-chip" :title="`模型：${current.model}`">{{ current.model }}</span>
              <span class="meta-dim">{{ fmtTime(current.createdAt) }}</span>
              <span v-if="current.durationMs" class="meta-dim">{{ (current.durationMs / 1000).toFixed(1) }}s</span>
            </div>
            <div v-if="current.kind === 'iterate' && current.feedback" class="feedback-echo">修改意见：{{ current.feedback }}</div>
            <div v-if="current.status === 'error' && current.error" class="error-box">{{ current.error }}</div>
            <div v-else-if="current.status === 'cancelled'" class="warn-box">已取消（下面是取消前已生成的内容）</div>

            <pre class="output selectable" :class="{ streaming: isRunning }">{{ displayOutput || (isRunning ? phaseText || '等待回复…' : '（空）') }}</pre>

            <div v-if="current.kind === 'evaluate' && current.status === 'done' && current.output.trim()" class="rewrite-row">
              <button class="btn btn-tinted btn-sm" :disabled="isRunning" @click="rewriteFromEvaluation">按这份评测改写一版 →</button>
            </div>

            <!-- 迭代 -->
            <div class="iterate">
              <div class="iterate-label">继续迭代</div>
              <div class="iterate-row">
                <input
                  ref="iterEl"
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
    </div>

    <!-- 模板与收藏（D） -->
    <section class="card lib" :class="{ collapsed: !libOpen }">
      <div class="lib-head">
        <div class="seg lib-seg">
          <button :class="{ on: libTab === 'templates' }" @click="setLibTab('templates')">
            模板库<span class="cnt">{{ templates.length }}</span>
          </button>
          <button :class="{ on: libTab === 'favorites' }" @click="setLibTab('favorites')">
            我的收藏<span class="cnt">{{ favorites.length }}</span>
          </button>
        </div>
        <div v-if="libOpen" class="lib-search-wrap">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4 4" />
          </svg>
          <input v-model="libQuery" class="lib-search" :placeholder="libTab === 'templates' ? '搜索模板（名称 / 分类 / 内容）' : '搜索收藏…'" />
        </div>
        <span class="lib-spacer" />
        <span v-if="libOpen" class="lib-hint">点一张卡片即可填入左侧输入框</span>
        <button class="btn btn-plain btn-sm" @click="libOpen = !libOpen">{{ libOpen ? '收起' : '展开' }}</button>
      </div>

      <div v-if="libOpen" class="lib-body">
        <template v-if="libTab === 'templates'">
          <div v-if="filteredTemplates.length === 0" class="lib-empty">没有匹配的模板</div>
          <div v-else class="lib-grid">
            <button v-for="t in filteredTemplates" :key="t.id" class="lib-card" :title="t.content" @click="applyTemplate(t)">
              <div class="lib-card-top">
                <span class="lib-name">{{ t.name }}</span>
                <span class="chip mini">{{ t.category }}</span>
                <span v-if="t.variables.length" class="chip mini accent">{{ t.variables.length }} 个变量</span>
                <button v-if="!t.builtin" class="icon-btn lib-del" title="删除自定义模板" @click.stop="removeTemplate(t.id)">
                  <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              <div class="lib-desc">{{ t.description || t.content.slice(0, 46) }}</div>
            </button>
          </div>
        </template>
        <template v-else>
          <div v-if="filteredFavorites.length === 0" class="lib-empty">
            还没有收藏。生成满意结果后，点结果右上角的「☆ 收藏」就会出现在这里。
          </div>
          <div v-else class="lib-grid">
            <button v-for="f in filteredFavorites" :key="f.id" class="lib-card" :title="f.content" @click="applyFavorite(f)">
              <div class="lib-card-top">
                <span class="lib-name">{{ f.title }}</span>
                <span v-if="f.category" class="chip mini">{{ f.category }}</span>
                <button class="icon-btn lib-del" title="删除这条收藏" @click.stop="removeFavorite(f.id)">
                  <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              <div class="lib-desc">{{ f.content.replace(/\s+/g, ' ').slice(0, 56) }}</div>
            </button>
          </div>
        </template>
      </div>
    </section>

    <!-- 变量填写弹窗 -->
    <div v-if="varDialog" class="modal-mask" @click.self="varDialog = null">
      <div class="modal card">
        <div class="modal-title">填写模板变量 · {{ varDialog.name }}</div>
        <div class="modal-sub">这个模板里有 {{ varDialog.variables.length }} 个可替换变量，填好后会自动填入左侧输入框。</div>
        <div class="modal-fields">
          <label v-for="v in varDialog.variables" :key="v" class="modal-field">
            <span class="mf-name">{{ v }}</span>
            <input v-model="varValues[v]" class="iter-input" :placeholder="`填写 ${v}`" @keydown.enter="confirmVars" />
          </label>
        </div>
        <div class="modal-actions">
          <button class="btn btn-secondary" @click="varDialog = null">取消</button>
          <button class="btn btn-primary" @click="confirmVars">填入模板</button>
        </div>
      </div>
    </div>

    <div class="toast fixed-toast" :class="{ show: !!toast }">{{ toast }}</div>
  </div>
</template>

<style scoped>
.wb-shell {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: 100%;
  min-height: 0;
}
.wb-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* ---------- 功能入口 ---------- */
.features-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 0 4px 7px;
}
.features-title {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.features-sub {
  font-size: 12px;
  color: var(--text-tertiary);
}
.feature-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.feat-card {
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 10px 12px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03);
  color: var(--text);
  cursor: pointer;
  min-width: 0;
  transition: transform 0.12s ease, border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}
.feat-card:hover {
  border-color: var(--border-strong);
  transform: translateY(-1px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
}
.feat-card.on {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.feat-card.on .feat-icon {
  background: var(--accent);
  color: #fff;
}
.feat-icon {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  background: var(--accent-soft);
  color: var(--accent);
  transition: background 0.15s ease, color 0.15s ease;
}
.feat-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}
.feat-name {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.feat-desc {
  font-size: 11.5px;
  color: var(--text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.features.compact .features-head {
  display: none;
}
.features.compact .feature-grid {
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 6px;
}
.features.compact .feat-card {
  padding: 7px 8px;
  gap: 7px;
  border-radius: 12px;
}
.features.compact .feat-icon {
  width: 26px;
  height: 26px;
  border-radius: 8px;
}
.features.compact .feat-desc {
  display: none;
}
.features.compact .feat-name {
  font-size: 12px;
}

/* ---------- 主编辑区 ---------- */
.wb {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
}
.pane {
  padding: 16px 18px 16px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
}
.pane-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  min-height: 30px;
  margin-bottom: 8px;
}
.pane-title {
  font-size: 16.5px;
  font-weight: 700;
  letter-spacing: -0.022em;
  white-space: nowrap;
}
.mode-seg > button {
  padding: 4px 12px;
  font-size: 12.5px;
}
.mode-hint {
  font-size: 12px;
  color: var(--text-tertiary);
  margin-bottom: 10px;
  min-height: 18px;
  line-height: 1.5;
}

.input-area {
  flex: 1;
  min-height: 120px;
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

.examples {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.ex-label {
  font-size: 11.5px;
  color: var(--text-tertiary);
  flex-shrink: 0;
}
.ex-chip {
  flex-shrink: 0;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--text-dim);
  font-size: 11.5px;
  padding: 3px 10px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.ex-chip:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--accent-soft);
}

.options {
  display: flex;
  gap: 8px 14px;
  margin-top: 10px;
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

.run-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  container-type: inline-size;
}
.run-spacer {
  flex: 1;
}
.shortcut {
  font-size: 11.5px;
  color: var(--text-tertiary);
  white-space: nowrap;
}
/* 行宽不够（例如选了名字很长的模型）时先收起快捷键提示，把空间让给模型条 */
@container (max-width: 520px) {
  .shortcut {
    display: none;
  }
}
.run-btn {
  min-width: 112px;
}
.phase {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--text-dim);
  font-size: 12.5px;
  margin-top: 10px;
}
.spinner {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 2px solid var(--bg-field-hover);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
  display: inline-block;
  flex-shrink: 0;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.error-box {
  margin-top: 10px;
}

/* ---------- 模型选择条 ---------- */
.model-anchor {
  position: relative;
  min-width: 0;
  max-width: 100%;
  flex: 0 1 auto;
}
.model-bar {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  box-sizing: border-box;
  height: 32px;
  padding: 0 10px 0 11px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--text);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  transition: border-color 0.15s ease, background 0.15s ease;
}
.model-bar:hover:not(:disabled),
.model-bar.open {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.model-bar:disabled {
  opacity: 0.6;
  cursor: default;
}
.model-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  flex: 0 1 auto;
  max-width: 130px;
}
.model-cap {
  font-size: 11.5px;
  font-weight: 400;
  color: var(--text-tertiary);
  flex-shrink: 0;
}
.model-tag {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--accent);
  background: var(--bg-elev);
  border: 1px solid var(--border);
  padding: 1px 5px;
  border-radius: 6px;
  white-space: nowrap;
  flex-shrink: 0;
}
.chev {
  color: var(--text-tertiary);
  flex-shrink: 0;
  transform: rotate(-90deg);
  transition: transform 0.15s ease;
}
.model-bar.open .chev {
  transform: rotate(90deg);
}
.pop-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}
.model-pop {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  width: 340px;
  max-height: 460px;
  z-index: 41;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 14px;
  box-shadow: var(--shadow-pop);
  user-select: none;
}
.pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px 8px 14px;
  font-size: 13px;
  font-weight: 700;
  border-bottom: 1px solid var(--separator);
  flex-shrink: 0;
}
.pop-scroll {
  overflow: auto;
  padding: 8px 8px 10px;
}
.pop-sec-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 6px 6px 4px;
}
.pop-sec-title {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-dim);
  letter-spacing: 0.02em;
}
.pop-sec-note {
  font-size: 11px;
  color: var(--text-tertiary);
}
.pop-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.pop-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  border: none;
  background: transparent;
  padding: 7px 8px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--text);
  cursor: pointer;
}
.pop-item:hover {
  background: var(--bg-hover);
}
.pop-item.sel {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}
.pop-item-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pop-item-tag {
  font-size: 10.5px;
  color: var(--text-dim);
  background: var(--bg-field);
  padding: 1px 6px;
  border-radius: 6px;
  white-space: nowrap;
}
.pop-item.sel .pop-item-tag {
  color: var(--accent);
}
.tick {
  flex-shrink: 0;
}
.pop-empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 8px 10px;
  font-size: 12.5px;
  color: var(--text-dim);
  line-height: 1.5;
}
.pop-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  padding: 8px 8px 4px;
  border-top: 1px solid var(--separator);
  flex-wrap: wrap;
}
.reason-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.reason-label {
  font-size: 12px;
  color: var(--text-dim);
}
.reason-seg > button {
  padding: 3px 9px;
  font-size: 12px;
}
.pop-group {
  margin-top: 6px;
}
.pop-group-name {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-tertiary);
  padding: 4px 8px 2px;
}
.pop-loading {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 8px;
  font-size: 12.5px;
  color: var(--text-dim);
}
.pop-err {
  margin: 8px 4px 0;
}

/* ---------- 结果区 ---------- */
.result-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 0 30px 24px;
}
.empty-glyph {
  width: 56px;
  height: 56px;
  border-radius: 17px;
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  color: var(--accent);
  margin-bottom: 4px;
}
.empty-big {
  font-size: 16.5px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
}
.empty-sub {
  font-size: 12.5px;
  color: var(--text-dim);
  line-height: 1.65;
  text-wrap: balance;
}
.meta {
  display: flex;
  gap: 7px;
  align-items: center;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.meta-dim {
  color: var(--text-tertiary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.model-chip {
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.feedback-echo {
  font-size: 12.5px;
  color: var(--text-dim);
  margin-bottom: 8px;
  white-space: pre-wrap;
  max-height: 60px;
  overflow: auto;
}
.output {
  flex: 1;
  min-height: 110px;
  overflow: auto;
  margin: 0;
  padding: 13px 15px;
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
.rewrite-row {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
}
.iterate {
  margin-top: 12px;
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
  min-width: 0;
  height: 34px;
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

/* ---------- 模板与收藏 ---------- */
.lib {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.lib-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
}
.lib-seg > button {
  padding: 4px 12px;
  font-size: 12.5px;
}
.cnt {
  margin-left: 5px;
  font-size: 11px;
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
}
.lib-search-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border-radius: 9px;
  background: var(--bg-field);
  color: var(--text-tertiary);
  width: 230px;
  flex-shrink: 0;
}
.lib-search {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  outline: none;
  font: inherit;
  font-size: 12.5px;
  color: var(--text);
  user-select: text;
}
.lib-search::placeholder {
  color: var(--text-tertiary);
}
.lib-spacer {
  flex: 1;
}
.lib-hint {
  font-size: 11.5px;
  color: var(--text-tertiary);
  white-space: nowrap;
}
.lib-body {
  max-height: 176px;
  overflow: auto;
  padding: 0 12px 12px;
}
.lib-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.lib-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  text-align: left;
  padding: 9px 11px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-elev-2);
  cursor: pointer;
  min-width: 0;
  transition: border-color 0.15s ease, background 0.15s ease, transform 0.1s ease;
}
.lib-card:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
  transform: translateY(-1px);
}
.lib-card-top {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.lib-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  min-width: 0;
}
.chip.mini {
  height: 17px;
  padding: 0 6px;
  font-size: 10px;
  flex-shrink: 0;
}
.lib-del {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}
.lib-del:hover {
  color: var(--danger);
  background: var(--danger-soft);
}
.lib-desc {
  font-size: 11.5px;
  color: var(--text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lib-empty {
  padding: 16px 6px 8px;
  text-align: center;
  font-size: 12.5px;
  color: var(--text-tertiary);
}

/* ---------- 变量弹窗 ---------- */
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(0, 0, 0, 0.28);
  display: grid;
  place-items: center;
  backdrop-filter: blur(4px);
}
.modal {
  width: min(420px, calc(100vw - 40px));
  padding: 20px 22px 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.modal-title {
  font-size: 15.5px;
  font-weight: 700;
  letter-spacing: -0.015em;
}
.modal-sub {
  font-size: 12px;
  color: var(--text-dim);
  line-height: 1.55;
}
.modal-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
  max-height: 280px;
  overflow: auto;
}
.modal-field {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mf-name {
  width: 104px;
  flex-shrink: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}
.fixed-toast {
  position: fixed;
  left: 50%;
  bottom: 34px;
  transform: translate(-50%, 8px);
  background: rgba(28, 28, 30, 0.92);
  color: #fff;
  padding: 8px 16px;
  border-radius: 999px;
  font-size: 12.5px;
  box-shadow: var(--shadow-pop);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.2s ease;
  z-index: 999;
  max-width: 80vw;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fixed-toast.show {
  opacity: 1;
  transform: translate(-50%, 0);
}

/* 窄屏（最小窗口 1060）：隐藏次要说明，保持两栏 */
@media (max-width: 1240px) {
  .lib-hint {
    display: none;
  }
  .lib-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>