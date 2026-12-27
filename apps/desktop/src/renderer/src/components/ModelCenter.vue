<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'

const props = defineProps<{
  status: DoubaoStatus | null
}>()

const emit = defineEmits<{
  (e: 'refresh-status'): void
  (e: 'open-dock'): void
}>()

const GROUP_TABS: { id: 'all' | 'domestic' | 'overseas' | 'local'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'domestic', label: '国内' },
  { id: 'overseas', label: '海外' },
  { id: 'local', label: '本地 / 自定义' }
]

const REASON: { id: ReasoningLevelId; label: string }[] = [
  { id: 'auto', label: '自动' },
  { id: 'low', label: '低' },
  { id: 'medium', label: '中' },
  { id: 'high', label: '高' }
]

const ov = ref<ModelsOverview | null>(null)
const err = ref('')
const dErr = ref('')
const refreshing = ref(false)
const groupTab = ref<'all' | 'domestic' | 'overseas' | 'local'>('all')
const expanded = ref<string | null>(null)

const drafts = reactive<Record<string, { baseUrl: string; apiKey: string }>>({})
const addDraft = reactive<Record<string, string>>({})
const note = reactive<Record<string, string>>({})
const busy = reactive<Record<string, string>>({})

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

const shownProviders = computed<ProviderView[]>(() => {
  const list = ov.value?.providers ?? []
  return groupTab.value === 'all' ? list : list.filter((p) => p.group === groupTab.value)
})

const configuredCount = computed(() => (ov.value?.providers ?? []).filter((p) => p.configured).length)

function syncDrafts(): void {
  for (const p of ov.value?.providers ?? []) {
    if (!drafts[p.id]) drafts[p.id] = { baseUrl: p.configured ? p.baseUrl : '', apiKey: '' }
    if (p.configured) drafts[p.id].baseUrl = p.baseUrl
  }
}
function draft(p: ProviderView): { baseUrl: string; apiKey: string } {
  if (!drafts[p.id]) drafts[p.id] = { baseUrl: p.configured ? p.baseUrl : '', apiKey: '' }
  return drafts[p.id]
}

async function load(): Promise<void> {
  try {
    ov.value = await window.promptdock.models.overview()
    err.value = ''
    syncDrafts()
  } catch (e) {
    err.value = msg(e)
  }
}

async function refreshDoubao(): Promise<void> {
  if (refreshing.value) return
  refreshing.value = true
  dErr.value = ''
  try {
    // 读模型菜单要在内嵌豆包页里做真实点击：页面隐藏时点击不生效，先展开豆包窗口再读
    emit('open-dock')
    await new Promise((r) => setTimeout(r, 1300))
    ov.value = await window.promptdock.models.refreshDoubao()
    emit('refresh-status')
  } catch (e) {
    dErr.value = msg(e)
  } finally {
    refreshing.value = false
  }
}

async function selectModel(id: string): Promise<void> {
  try {
    ov.value = await window.promptdock.models.select(id)
  } catch (e) {
    dErr.value = msg(e)
  }
}

async function setReasoning(level: ReasoningLevelId): Promise<void> {
  try {
    ov.value = await window.promptdock.models.setReasoning(level)
  } catch (e) {
    dErr.value = msg(e)
  }
}

function toggle(p: ProviderView): void {
  expanded.value = expanded.value === p.id ? null : p.id
}

function onBaseInput(id: string, e: Event): void {
  const v = (e.target as HTMLInputElement).value
  if (!drafts[id]) drafts[id] = { baseUrl: '', apiKey: '' }
  drafts[id].baseUrl = v
}
function onKeyInput(id: string, e: Event): void {
  const v = (e.target as HTMLInputElement).value
  if (!drafts[id]) drafts[id] = { baseUrl: '', apiKey: '' }
  drafts[id].apiKey = v
}
function onAddInput(id: string, e: Event): void {
  addDraft[id] = (e.target as HTMLInputElement).value
}

function candidates(p: ProviderView): string[] {
  const have = new Set(p.models)
  const out: string[] = []
  for (const m of [...p.available, ...p.suggestedModels]) {
    if (!have.has(m) && !out.includes(m)) out.push(m)
  }
  return out.slice(0, 80)
}

async function saveAndFetch(p: ProviderView): Promise<void> {
  if (busy[p.id]) return
  busy[p.id] = 'save'
  note[p.id] = ''
  const d = draft(p)
  try {
    try {
      ov.value = await window.promptdock.providers.save(p.id, { apiKey: d.apiKey, baseUrl: d.baseUrl })
      d.apiKey = ''
      syncDrafts()
    } catch (e) {
      note[p.id] = `保存失败：${msg(e)}`
      return
    }
    try {
      const r = await window.promptdock.providers.fetchModels(p.id)
      ov.value = r.overview
      note[p.id] = r.live
        ? `✓ 已拉取到 ${r.available.length} 个模型，其中 ${r.models.length} 个已加入模型条${r.note ? '（' + r.note + '）' : ''}`
        : r.note || '服务商没有返回模型列表，已使用预置建议模型'
      syncDrafts()
    } catch (e) {
      note[p.id] = `已保存，但拉取模型失败：${msg(e)}（可在下面手动添加模型名）`
    }
  } finally {
    busy[p.id] = ''
  }
}

async function test(p: ProviderView): Promise<void> {
  if (busy[p.id]) return
  busy[p.id] = 'test'
  note[p.id] = ''
  try {
    const r = await window.promptdock.providers.test(p.id)
    note[p.id] = r.ok ? `✓ ${r.message}（${r.latencyMs} ms）` : r.message
  } catch (e) {
    note[p.id] = msg(e)
  } finally {
    busy[p.id] = ''
  }
}

async function remove(p: ProviderView): Promise<void> {
  if (busy[p.id]) return
  if (!window.confirm(`删除「${p.name}」的 API Key 与模型配置？`)) return
  busy[p.id] = 'remove'
  try {
    ov.value = await window.promptdock.providers.remove(p.id)
    drafts[p.id] = { baseUrl: '', apiKey: '' }
    note[p.id] = '已删除配置'
  } catch (e) {
    note[p.id] = msg(e)
  } finally {
    busy[p.id] = ''
  }
}

async function addModel(p: ProviderView): Promise<void> {
  const m = (addDraft[p.id] || '').trim()
  if (!m) return
  try {
    ov.value = await window.promptdock.providers.save(p.id, { models: [...p.models, m] })
    addDraft[p.id] = ''
    note[p.id] = `已添加模型「${m}」`
  } catch (e) {
    note[p.id] = msg(e)
  }
}

async function removeModel(p: ProviderView, m: string): Promise<void> {
  try {
    ov.value = await window.promptdock.providers.save(p.id, { models: p.models.filter((x) => x !== m) })
    note[p.id] = `已移除模型「${m}」`
  } catch (e) {
    note[p.id] = msg(e)
  }
}

function openUrl(url: string | null): void {
  if (url) window.open(url, '_blank')
}

const loginText = (): string => {
  const s = props.status
  if (!s) return '未知'
  if (!s.loaded) return '尚未打开豆包页面（点「打开豆包窗口」加载并登录）'
  if (s.loggedIn) return s.loginBy === 'input' ? '已登录（页面输入框可用）' : '已登录（检测到登录 cookie）'
  if (s.loginBy === 'login-button') return '未登录（游客态）：选模型 / 切换模型前需要先扫码登录一次'
  return '无法判断（点「打开豆包窗口」查看）'
}
const loginDot = (): string => {
  const s = props.status
  if (!s || !s.loaded) return ''
  if (s.loggedIn) return 'ok'
  if (s.loginBy === 'login-button') return 'warn'
  return ''
}

const fmtTime = (t: number): string => {
  const d = new Date(t)
  return `${d.getMonth() + 1}/${d.getDate()} ${d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="mc">
    <div v-if="err" class="error-box mb">{{ err }}</div>

    <!-- 豆包账号 -->
    <section class="card block">
      <div class="block-head">
        <div class="block-titles">
          <div class="block-title">
            豆包账号
            <span class="badge">消耗个人账号额度 · 免 API Key</span>
          </div>
          <div class="block-sub">
            直接驱动内嵌豆包网页的「工作」模式：豆包 / DeepSeek / Kimi / Qwen / GLM… 菜单里选哪个就用哪个，消耗你的豆包账号额度。
          </div>
        </div>
        <div class="block-actions">
          <button class="btn btn-tinted btn-sm" :disabled="refreshing" @click="refreshDoubao">
            {{ refreshing ? '读取中…' : ov && ov.doubao.models.length ? '刷新豆包模型列表' : '读取豆包模型列表' }}
          </button>
          <button class="btn btn-secondary btn-sm" @click="emit('open-dock')">打开豆包窗口（登录 / 查看）</button>
        </div>
      </div>

      <div class="krows">
        <div class="krow">
          <span class="k">登录状态</span>
          <span class="v"><span class="dot" :class="loginDot()" />{{ loginText() }}</span>
        </div>
        <div class="krow">
          <span class="k">当前模型</span>
          <span class="v">
            <template v-if="ov && ov.selectedProvider === 'doubao'">{{ ov.selectedName }}<span v-if="ov.selectedTag" class="mtag">{{ ov.selectedTag }}</span></template>
            <span v-else class="dim">当前选中的是 API 模型（在输入框底部的模型条里可随时切回豆包账号模型）</span>
          </span>
        </div>
        <div class="krow">
          <span class="k">推理强度</span>
          <div class="v">
            <div class="seg">
              <button v-for="r in REASON" :key="r.id" :class="{ on: (ov?.reasoning ?? 'auto') === r.id }" @click="setReasoning(r.id)">
                {{ r.label }}
              </button>
            </div>
            <span class="dim">自动 = 跟随豆包页面默认</span>
          </div>
        </div>
        <div class="krow">
          <span class="k">豆包模型</span>
          <div class="v wrap">
            <template v-if="ov && ov.doubao.models.length">
              <button
                v-for="m in ov.doubao.models"
                :key="m.id"
                class="mchip click"
                :class="{ on: ov.selected === m.id }"
                title="设为当前模型"
                @click="selectModel(m.id)"
              >
                {{ m.name }}<span v-if="m.tag" class="mtag">{{ m.tag }}</span>
              </button>
            </template>
            <span v-else class="dim">
              还没读取过（或读取结果未缓存）：点右上角「读取豆包模型列表」。读取时会让内嵌豆包页面切到「工作」模式并展开模型菜单，只读不改设置。
            </span>
          </div>
        </div>
        <div v-if="ov && ov.doubao.updatedAt" class="krow">
          <span class="k">最近读取</span>
          <span class="v dim">{{ fmtTime(ov.doubao.updatedAt) }} · 共 {{ ov.doubao.models.length }} 个模型（与豆包网页工作模式菜单一致）</span>
        </div>
      </div>
      <div v-if="dErr" class="error-box in">{{ dErr }}</div>
    </section>

    <!-- API 服务商 -->
    <section class="card block">
      <div class="block-head">
        <div class="block-titles">
          <div class="block-title">
            API 模型
            <span class="badge">{{ configuredCount }} 家已接入</span>
          </div>
          <div class="block-sub">
            选服务商 → 填 API Key（Base URL 有默认值，可改成中转地址）→ 保存并拉取模型 → 在输入框底部的模型条里直接选。Key 用系统加密（Windows DPAPI）存在本机，界面只显示后 4 位。
          </div>
        </div>
        <div class="block-actions">
          <div class="seg">
            <button v-for="g in GROUP_TABS" :key="g.id" :class="{ on: groupTab === g.id }" @click="groupTab = g.id">{{ g.label }}</button>
          </div>
        </div>
      </div>

      <div class="plist">
        <div v-for="p in shownProviders" :key="p.id" class="prow" :class="{ open: expanded === p.id, configured: p.configured }">
          <button class="prow-head" @click="toggle(p)">
            <span class="dot" :class="p.configured ? 'ok' : ''" />
            <span class="pname">{{ p.name }}</span>
            <span class="pproto">{{ p.protocol === 'openai' ? 'OpenAI 兼容' : p.protocol === 'anthropic' ? 'Anthropic 原生' : 'Gemini 原生' }}</span>
            <span class="pstate">{{ p.configured ? (p.hasKey ? '已配置' : '已配置（无 Key）') + ' · ' + p.models.length + ' 个模型' : '未配置' }}</span>
            <svg class="pchev" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>

          <div v-if="expanded === p.id" class="pbody">
            <div class="phint">
              {{ p.hint }}
              <a v-if="p.keyUrl" class="plink" href="#" @click.prevent="openUrl(p.keyUrl)">去获取 Key ↗</a>
            </div>
            <div class="pform">
              <label class="fl">
                <span>Base URL</span>
                <input
                  class="finput"
                  :value="draft(p).baseUrl"
                  :placeholder="p.defaultBaseUrl || 'https://你的接口地址/v1'"
                  spellcheck="false"
                  @input="onBaseInput(p.id, $event)"
                />
              </label>
              <label class="fl">
                <span>API Key</span>
                <input
                  class="finput"
                  type="password"
                  autocomplete="off"
                  :value="draft(p).apiKey"
                  :placeholder="p.hasKey ? '已保存：' + p.keyMask + '（留空保持不变）' : p.requiresKey ? '粘贴你的 API Key' : '可留空（本地服务通常不需要 Key）'"
                  @input="onKeyInput(p.id, $event)"
                />
              </label>
            </div>
            <div class="pactions">
              <button class="btn btn-primary btn-sm" :disabled="!!busy[p.id]" @click="saveAndFetch(p)">
                {{ busy[p.id] === 'save' ? '保存并拉取中…' : '保存并拉取模型' }}
              </button>
              <button class="btn btn-secondary btn-sm" :disabled="!p.configured || !!busy[p.id]" @click="test(p)">
                {{ busy[p.id] === 'test' ? '测试中…' : '测试连接' }}
              </button>
              <button v-if="p.configured" class="btn btn-danger btn-sm" :disabled="!!busy[p.id]" @click="remove(p)">删除配置</button>
              <span v-if="p.baseUrl && p.baseUrl !== p.defaultBaseUrl" class="pnote">当前地址：{{ p.baseUrl }}</span>
            </div>
            <div v-if="note[p.id]" class="pnote line">{{ note[p.id] }}</div>

            <div v-if="p.configured" class="pmodels">
              <div class="pmlabel">已加入模型条（在输入框底部可切换）</div>
              <div class="chips">
                <span v-for="m in p.models" :key="m" class="mchip on">
                  {{ m }}
                  <button class="x" title="从模型条移除" @click="removeModel(p, m)">×</button>
                </span>
                <span v-if="!p.models.length" class="dim">还没有模型：点「保存并拉取模型」或手动添加</span>
              </div>
              <div class="addmodel">
                <input
                  class="finput"
                  :list="'dl-' + p.id"
                  :value="addDraft[p.id] || ''"
                  placeholder="手动添加模型名（如 gpt-4o-mini / ep-…）"
                  spellcheck="false"
                  @input="onAddInput(p.id, $event)"
                  @keydown.enter="addModel(p)"
                />
                <datalist :id="'dl-' + p.id">
                  <option v-for="c in candidates(p)" :key="c" :value="c" />
                </datalist>
                <button class="btn btn-secondary btn-sm" @click="addModel(p)">添加</button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div v-if="!ov && !err" class="dim pad">正在加载模型中心…</div>
    </section>
  </div>
</template>

<style scoped>
.mc {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.mb {
  margin-bottom: 2px;
}
.block {
  overflow: hidden;
}
.block-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 18px 12px;
  flex-wrap: wrap;
}
.block-titles {
  min-width: 240px;
  flex: 1;
}
.block-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.badge {
  font-size: 11px;
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 2px 8px;
  border-radius: 999px;
  white-space: nowrap;
}
.block-sub {
  margin-top: 5px;
  font-size: 12px;
  color: var(--text-dim);
  line-height: 1.6;
}
.block-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.krows {
  border-top: 1px solid var(--separator);
}
.krow {
  display: flex;
  gap: 14px;
  padding: 10px 18px;
  align-items: center;
  font-size: 13px;
}
.krow + .krow {
  border-top: 1px solid var(--separator);
}
.k {
  width: 96px;
  flex-shrink: 0;
  color: var(--text-dim);
}
.v {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  line-height: 1.55;
  flex-wrap: wrap;
}
.v.wrap {
  gap: 6px;
}
.dim {
  color: var(--text-tertiary);
  font-size: 12.5px;
}
.dim.pad {
  padding: 12px 18px;
}
.in {
  margin: 0 18px 14px;
}

.mchip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-field);
  color: var(--text);
  font-size: 12px;
  white-space: nowrap;
}
.mchip.click {
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.mchip.click:hover {
  border-color: var(--accent);
}
.mchip.on {
  background: var(--accent-soft);
  border-color: transparent;
  color: var(--accent);
  font-weight: 600;
}
.mtag {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--text-dim);
  background: var(--bg-elev);
  padding: 1px 5px;
  border-radius: 5px;
}
.mchip.on .mtag {
  color: var(--accent);
}
.mchip .x {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
  padding: 0 0 0 2px;
  opacity: 0.7;
}
.mchip .x:hover {
  opacity: 1;
  color: var(--danger-text);
}

/* 服务商列表 */
.plist {
  border-top: 1px solid var(--separator);
}
.prow + .prow {
  border-top: 1px solid var(--separator);
}
.prow-head {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 18px;
  border: none;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  text-align: left;
  font-size: 13px;
}
.prow-head:hover {
  background: var(--bg-hover);
}
.pname {
  font-weight: 600;
  white-space: nowrap;
}
.pproto {
  font-size: 11px;
  color: var(--text-tertiary);
  background: var(--bg-field);
  padding: 1px 7px;
  border-radius: 999px;
  white-space: nowrap;
}
.pstate {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-tertiary);
  white-space: nowrap;
}
.prow.configured .pstate {
  color: var(--ok-text);
}
.pchev {
  color: var(--text-tertiary);
  transform: rotate(0deg);
  transition: transform 0.15s ease;
  flex-shrink: 0;
}
.prow.open .pchev {
  transform: rotate(90deg);
}

.pbody {
  padding: 4px 18px 16px 40px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.phint {
  font-size: 12px;
  color: var(--text-dim);
  line-height: 1.6;
}
.plink {
  color: var(--accent);
  text-decoration: none;
  margin-left: 6px;
  white-space: nowrap;
}
.plink:hover {
  text-decoration: underline;
}
.pform {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.fl {
  display: flex;
  align-items: center;
  gap: 10px;
}
.fl > span {
  width: 72px;
  flex-shrink: 0;
  font-size: 12.5px;
  color: var(--text-dim);
}
.finput {
  flex: 1;
  min-width: 0;
  height: 32px;
  border-radius: 9px;
  border: 1.5px solid transparent;
  background: var(--bg-field);
  color: var(--text);
  padding: 0 11px;
  font: inherit;
  font-size: 12.5px;
  outline: none;
  user-select: text;
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.finput::placeholder {
  color: var(--text-tertiary);
}
.finput:focus {
  background: var(--bg-elev);
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-ring);
}
.pactions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.pnote {
  font-size: 12px;
  color: var(--text-dim);
}
.pnote.line {
  background: var(--bg-field);
  padding: 7px 10px;
  border-radius: 9px;
  line-height: 1.55;
  word-break: break-word;
}
.pmodels {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 10px;
  border-top: 1px dashed var(--separator);
}
.pmlabel {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-tertiary);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.addmodel {
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>