<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import McpPanel from './McpPanel.vue'
import ModelCenter from './ModelCenter.vue'

const props = defineProps<{
  info: AppInfo | null
  status: DoubaoStatus | null
  settings: Record<string, unknown>
}>()

const emit = defineEmits<{
  (e: 'refresh-status'): void
  (e: 'settings-changed', key: string, value: unknown): void
  (e: 'open-dock'): void
}>()

const checks = ref<SelfCheckItem[] | null>(null)
const checking = ref(false)
const msg = ref('')
let msgTimer: number | null = null
const defaultMode = ref(props.settings['optimize.defaultMode'] === 'basic-system' ? 'basic-system' : 'basic-user')
const deepThink = ref(props.settings['optimize.deepThink'] === true)
const webSearch = ref(props.settings['optimize.webSearch'] === true)
const newChat = ref(props.settings['optimize.newChat'] !== false)
const autoDeleteConversation = ref(props.settings['doubao.autoDeleteConversation'] !== false)

function flash(text: string): void {
  msg.value = text
  if (msgTimer !== null) window.clearTimeout(msgTimer)
  msgTimer = window.setTimeout(() => {
    msg.value = ''
    msgTimer = null
  }, 1800)
}

async function setKey(key: string, value: unknown): Promise<void> {
  try {
    await window.promptdock.settings.set(key, value)
    emit('settings-changed', key, value)
    flash('已保存')
  } catch (e) {
    flash(e instanceof Error ? e.message : String(e))
  }
}

async function runSelfCheck(): Promise<void> {
  checking.value = true
  try {
    checks.value = await window.promptdock.doubao.selfCheck()
  } catch (e) {
    flash(e instanceof Error ? e.message : String(e))
  } finally {
    checking.value = false
  }
}

async function reloadPage(): Promise<void> {
  try {
    await window.promptdock.doubao.reload()
    emit('refresh-status')
  } catch (e) {
    flash(e instanceof Error ? e.message : String(e))
  }
}

async function clearSession(): Promise<void> {
  if (!window.confirm('确定退出豆包登录并清空本软件的豆包分区数据吗？（需要重新扫码登录）')) return
  try {
    await window.promptdock.doubao.clearSession()
    emit('refresh-status')
  } catch (e) {
    flash(e instanceof Error ? e.message : String(e))
  }
}

const loginText = (): string => {
  const s = props.status
  if (!s) return '未知'
  if (!s.loaded) return '尚未打开豆包页面'
  if (s.loggedIn) return s.loginBy === 'input' ? '已登录（页面输入框可用）' : '已登录（检测到登录 cookie）'
  if (s.loginBy === 'login-button') return '未登录（页面出现登录按钮）'
  return '无法判断（请打开豆包连接窗口查看）'
}

const loginDot = (): string => {
  const s = props.status
  if (!s || !s.loaded) return ''
  if (s.loggedIn) return 'ok'
  if (s.loginBy === 'login-button') return 'warn'
  return ''
}

onUnmounted(() => {
  if (msgTimer !== null) window.clearTimeout(msgTimer)
})
</script>

<template>
  <div class="settings">
    <div class="settings-inner">
      <h1 class="page-title">设置</h1>

      <!-- 模型中心（v0.3.1）：豆包账号模型 + API 服务商 -->
      <div class="sec">
        <div class="sec-title">模型中心</div>
        <ModelCenter :status="status" @refresh-status="emit('refresh-status')" @open-dock="emit('open-dock')" />
      </div>

      <!-- 模型后端说明 -->
      <div class="sec">
        <div class="sec-title">当前模型后端</div>
        <section class="card">
          <div class="row">
            <span class="k">路由方式</span>
            <span class="v">模型中心统一路由：在工作台输入框底部的「模型」条里选中的模型，工作台与 MCP 工具共用</span>
          </div>
          <div class="row">
            <span class="k">豆包账号</span>
            <span class="v">内嵌豆包网页 ·「工作」模式 · 消耗你的豆包个人账号额度（免 API Key，需在内嵌窗口登录一次）</span>
          </div>
          <div class="row">
            <span class="k">API 模型</span>
            <span class="v">OpenAI 兼容 / Anthropic 原生 / Gemini 原生 三类协议；国内、海外、本地共 24 家预设 + 自定义接口</span>
          </div>
          <div class="row">
            <span class="k">能力</span>
            <span class="v">流式输出 · 豆包账号可选模型与推理强度 · 任务类型：优化 / 迭代 / 评测 / 改写 / 对比 / 提取变量 / 图像与视频提示词</span>
          </div>
        </section>
      </div>

      <!-- 豆包网页驱动 -->
      <div class="sec">
        <div class="sec-title">豆包网页驱动</div>
        <section class="card">
          <div class="row">
            <span class="k">登录状态</span>
            <span class="v"><span class="dot" :class="loginDot()" />{{ loginText() }}</span>
          </div>
          <div class="row">
            <span class="k">当前页面</span>
            <span class="v mono">{{ status?.url || '—' }}</span>
          </div>
          <div class="row">
            <span class="k">用完自动删豆包会话</span>
            <div class="v end">
              <span class="switch">
                <input v-model="autoDeleteConversation" type="checkbox" @change="setKey('doubao.autoDeleteConversation', autoDeleteConversation)" />
                <span class="track" />
              </span>
            </div>
          </div>
          <div class="row">
            <span class="k">选择器表</span>
            <span class="v mono">
              v{{ status?.selectorsVersion ?? '?' }} · {{ status?.selectorsSource === 'user' ? '用户文件' : '内置默认' }} ·
              {{ info?.selectorsPath }}
            </span>
          </div>
          <div v-if="status?.loadError" class="row">
            <span class="k">加载错误</span>
            <span class="v"><span class="error-box">{{ status.loadError }}</span></span>
          </div>

          <div class="note pad">「用完自动删豆包会话」开启时（默认）：每次任务结束会自动删掉这次在豆包侧新建的那条会话，豆包聊天列表不再越堆越多；PromptDock 自己的历史记录照常保留。复用旧会话（关闭「每次新建对话」）时不会删。</div>

          <div class="row action-row">
            <button class="btn btn-tinted btn-sm" :disabled="checking" @click="runSelfCheck">
              {{ checking ? '自检中…' : '运行驱动自检' }}
            </button>
            <button class="btn btn-secondary btn-sm" @click="reloadPage">重新加载豆包页面</button>
            <button class="btn btn-danger btn-sm" @click="clearSession">退出登录 / 清空豆包数据</button>
            <span v-if="msg" class="saved-msg">{{ msg }}</span>
          </div>

          <div v-if="checks" class="checks">
            <div v-for="(c, i) in checks" :key="i" class="check-item">
              <span class="mark" :class="c.ok ? 'ok' : 'bad'">
                <svg v-if="c.ok" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                <svg v-else viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </span>
              <span class="cname">{{ c.name }}</span>
              <span class="cvia mono">{{ c.via || '—' }}</span>
              <span class="cnote">{{ c.note }}</span>
            </div>
            <div class="note">
              自检前需先点右上角「豆包」状态胶囊让页面加载出来。若有失败项：编辑
              <code>{{ info?.selectorsPath }}</code> 里的对应候选项（支持 css 或可见文案 text），保存后无需重启。
            </div>
          </div>
          <div v-else class="note pad">
            「驱动自检」会逐一检查：输入框 / 发送按钮 / 回复区 / 停止按钮 / 新对话按钮 / 登录按钮 能否被找到。
          </div>
        </section>
      </div>

      <!-- MCP 服务（P2 新增） -->
      <div class="sec">
        <div class="sec-title">MCP 服务</div>
        <McpPanel />
      </div>

      <!-- 默认选项 -->
      <div class="sec">
        <div class="sec-title">默认选项</div>
        <section class="card">
          <div class="row">
            <span class="k">默认模式</span>
            <div class="v">
              <div class="seg">
                <button :class="{ on: defaultMode === 'basic-user' }" @click="defaultMode = 'basic-user'; setKey('optimize.defaultMode', 'basic-user')">
                  用户提示词
                </button>
                <button :class="{ on: defaultMode === 'basic-system' }" @click="defaultMode = 'basic-system'; setKey('optimize.defaultMode', 'basic-system')">
                  系统提示词
                </button>
              </div>
            </div>
          </div>
          <div class="row">
            <span class="k">每次新建对话</span>
            <div class="v end">
              <span class="switch">
                <input v-model="newChat" type="checkbox" @change="setKey('optimize.newChat', newChat)" />
                <span class="track" />
              </span>
            </div>
          </div>
          <div class="row">
            <span class="k">深度思考</span>
            <div class="v end">
              <span class="switch">
                <input v-model="deepThink" type="checkbox" @change="setKey('optimize.deepThink', deepThink)" />
                <span class="track" />
              </span>
            </div>
          </div>
          <div class="row">
            <span class="k">联网搜索</span>
            <div class="v end">
              <span class="switch">
                <input v-model="webSearch" type="checkbox" @change="setKey('optimize.webSearch', webSearch)" />
                <span class="track" />
              </span>
            </div>
          </div>
          <div class="note pad">工作台里的开关会即时写回这里；默认每次「新建对话」，避免把上一轮回复当成这一轮结果。</div>
        </section>
      </div>

      <!-- 数据与运行环境 -->
      <div class="sec">
        <div class="sec-title">数据与运行环境</div>
        <section class="card">
          <div class="row"><span class="k">数据目录</span><span class="v mono">{{ info?.dataDir }}</span></div>
          <div class="row"><span class="k">数据库</span><span class="v mono">{{ info?.dbPath }}</span></div>
          <div class="row"><span class="k">版本</span><span class="v">v{{ info?.version }} · {{ info?.phase }} {{ info?.phaseLabel }}</span></div>
          <div class="row">
            <span class="k">运行时</span>
            <span class="v dim">Electron {{ info?.electron }} · Chromium {{ info?.chromium }} · Node {{ info?.node }}</span>
          </div>
          <div class="note pad">豆包登录态保存在数据目录的 Partitions\doubao 下，只在本机使用，不会上传到任何服务器。</div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings {
  height: 100%;
  overflow: auto;
  user-select: text;
}
.settings-inner {
  max-width: 880px;
  margin: 0 auto;
  padding: 4px 6px 30px;
}

.page-title {
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.03em;
  padding: 2px 4px 14px;
}

.sec {
  margin-bottom: 22px;
}
.sec-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-tertiary);
  padding: 0 6px 7px;
  letter-spacing: 0.01em;
}

.row {
  display: flex;
  gap: 14px;
  padding: 11px 18px;
  align-items: center;
  font-size: 13px;
}
.row + .row {
  border-top: 1px solid var(--separator);
}
.k {
  width: 112px;
  flex-shrink: 0;
  color: var(--text-dim);
}
.v {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  word-break: break-all;
  line-height: 1.55;
}
.v.end {
  justify-content: flex-end;
}
.v.dim {
  color: var(--text-dim);
}

.action-row {
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-start;
}
.saved-msg {
  color: var(--ok-text);
  font-size: 12.5px;
  margin-left: 4px;
}

.checks {
  margin: 0 18px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--separator);
}
.check-item {
  display: grid;
  grid-template-columns: 22px 128px 1fr;
  column-gap: 8px;
  row-gap: 1px;
  padding: 7px 10px;
  border-radius: 10px;
  background: var(--bg-field);
  font-size: 12.5px;
  align-items: center;
}
.mark {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: grid;
  place-items: center;
}
.mark.ok {
  background: var(--ok-soft);
  color: var(--ok-text);
}
.mark.bad {
  background: var(--danger-soft);
  color: var(--danger-text);
}
.cname {
  font-weight: 500;
}
.cvia {
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cnote {
  grid-column: 2 / -1;
  color: var(--text-tertiary);
  font-size: 11.5px;
}

.note {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-tertiary);
  line-height: 1.6;
}
.note.pad {
  padding: 0 18px 14px;
  margin-top: 0;
}
</style>