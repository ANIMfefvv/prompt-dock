<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{
  info: AppInfo | null
  status: DoubaoStatus | null
  settings: Record<string, unknown>
}>()

const emit = defineEmits<{
  (e: 'refresh-status'): void
  (e: 'settings-changed', key: string, value: unknown): void
}>()

const checks = ref<SelfCheckItem[] | null>(null)
const checking = ref(false)
const msg = ref('')
const defaultMode = ref(props.settings['optimize.defaultMode'] === 'basic-system' ? 'basic-system' : 'basic-user')
const deepThink = ref(props.settings['optimize.deepThink'] === true)
const webSearch = ref(props.settings['optimize.webSearch'] === true)
const newChat = ref(props.settings['optimize.newChat'] !== false)

async function setKey(key: string, value: unknown): Promise<void> {
  try {
    await window.promptdock.settings.set(key, value)
    emit('settings-changed', key, value)
    msg.value = '已保存'
    setTimeout(() => (msg.value = ''), 1200)
  } catch (e) {
    msg.value = e instanceof Error ? e.message : String(e)
  }
}

async function runSelfCheck(): Promise<void> {
  checking.value = true
  try {
    checks.value = await window.promptdock.doubao.selfCheck()
  } catch (e) {
    msg.value = e instanceof Error ? e.message : String(e)
  } finally {
    checking.value = false
  }
}

async function reloadPage(): Promise<void> {
  try {
    await window.promptdock.doubao.reload()
    emit('refresh-status')
  } catch (e) {
    msg.value = e instanceof Error ? e.message : String(e)
  }
}

async function clearSession(): Promise<void> {
  if (!window.confirm('确定退出豆包登录并清空本软件的豆包分区数据吗？（需要重新扫码登录）')) return
  try {
    await window.promptdock.doubao.clearSession()
    emit('refresh-status')
  } catch (e) {
    msg.value = e instanceof Error ? e.message : String(e)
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
</script>

<template>
  <div class="settings">
    <section class="card">
      <div class="card-title">模型后端</div>
      <div class="row"><span class="k">当前后端</span><span class="v">doubao-web · 豆包网页版（用豆包登录态，免 API Key）</span></div>
      <div class="row"><span class="k">能力</span><span class="v">文本 · 流式 · 深度思考（尽力切换）· 联网搜索（尽力切换）</span></div>
      <div class="note">v0.2.0 只有这一个后端；ark / OpenAI 兼容 / Ollama 在 v0.5.0 接入（Provider 接口已就位）。</div>
    </section>

    <section class="card">
      <div class="card-title">豆包网页驱动</div>
      <div class="row"><span class="k">登录状态</span><span class="v">{{ loginText() }}</span></div>
      <div class="row"><span class="k">当前页面</span><span class="v mono">{{ status?.url || '—' }}</span></div>
      <div class="row">
        <span class="k">选择器表</span>
        <span class="v mono">v{{ status?.selectorsVersion ?? '?' }} · {{ status?.selectorsSource === 'user' ? '用户文件' : '内置默认' }} · {{ info?.selectorsPath }}</span>
      </div>
      <div v-if="status?.loadError" class="row"><span class="k">加载错误</span><span class="v err">{{ status.loadError }}</span></div>

      <div class="btn-row">
        <button class="btn" :disabled="checking" @click="runSelfCheck">{{ checking ? '自检中…' : '运行驱动自检' }}</button>
        <button class="btn" @click="reloadPage">重新加载豆包页面</button>
        <button class="btn danger" @click="clearSession">退出登录 / 清空豆包数据</button>
        <span v-if="msg" class="msg">{{ msg }}</span>
      </div>

      <div v-if="checks" class="checks">
        <div v-for="(c, i) in checks" :key="i" class="check-item" :class="{ ok: c.ok, bad: !c.ok }">
          <span class="mark">{{ c.ok ? '✓' : '✗' }}</span>
          <span class="cname">{{ c.name }}</span>
          <span class="cvia mono">{{ c.via || '—' }}</span>
          <span class="cnote">{{ c.note }}</span>
        </div>
        <div class="note">
          自检前需先打开右上角「豆包连接」让页面加载出来。若有 ✗：编辑
          <code>{{ info?.selectorsPath }}</code> 里的对应候选项（支持 css 或可见文案 text），保存后无需重启。
        </div>
      </div>
      <div v-else class="note">「驱动自检」会逐一检查：输入框 / 发送按钮 / 回复区 / 停止按钮 / 新对话按钮 / 登录按钮 能否被找到。</div>
    </section>

    <section class="card">
      <div class="card-title">默认选项</div>
      <div class="row">
        <span class="k">默认模式</span>
        <span class="v">
          <select v-model="defaultMode" @change="setKey('optimize.defaultMode', defaultMode)">
            <option value="basic-user">优化用户提示词</option>
            <option value="basic-system">优化系统提示词</option>
          </select>
        </span>
      </div>
      <div class="row">
        <span class="k">每次新建对话</span>
        <span class="v"><input v-model="newChat" type="checkbox" @change="setKey('optimize.newChat', newChat)" /></span>
      </div>
      <div class="row">
        <span class="k">深度思考</span>
        <span class="v"><input v-model="deepThink" type="checkbox" @change="setKey('optimize.deepThink', deepThink)" /></span>
      </div>
      <div class="row">
        <span class="k">联网搜索</span>
        <span class="v"><input v-model="webSearch" type="checkbox" @change="setKey('optimize.webSearch', webSearch)" /></span>
      </div>
      <div class="note">工作台里的开关会即时写回这里；这一版默认每次“新建对话”，避免把上一轮回复当成这一轮结果。</div>
    </section>

    <section class="card">
      <div class="card-title">数据与运行环境</div>
      <div class="row"><span class="k">数据目录</span><span class="v mono">{{ info?.dataDir }}</span></div>
      <div class="row"><span class="k">数据库</span><span class="v mono">{{ info?.dbPath }}</span></div>
      <div class="row"><span class="k">版本</span><span class="v">{{ info?.version }} · {{ info?.phase }} {{ info?.phaseLabel }}</span></div>
      <div class="row"><span class="k">运行时</span><span class="v">Electron {{ info?.electron }} · Chromium {{ info?.chromium }} · Node {{ info?.node }}</span></div>
      <div class="note">豆包登录态保存在数据目录的 Partitions\doubao 下，只在本机使用，不会上传到任何服务器。</div>
    </section>
  </div>
</template>

<style scoped>
.settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow: auto;
  height: 100%;
  padding-right: 4px;
  user-select: text;
}

.card {
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 18px;
}

.card-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-dim);
  letter-spacing: 0.4px;
  margin-bottom: 10px;
}

.row {
  display: flex;
  gap: 14px;
  padding: 6px 0;
  border-bottom: 1px dashed var(--border);
  align-items: center;
}
.row:last-of-type {
  border-bottom: none;
}
.k {
  width: 110px;
  flex-shrink: 0;
  color: var(--text-dim);
  font-size: 13px;
}
.v {
  font-size: 13px;
  word-break: break-all;
}
.mono {
  font-family: 'Cascadia Code', Consolas, monospace;
  font-size: 12px;
}
.err {
  color: #ff9d9d;
}

.note {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-dim);
}

.btn-row {
  display: flex;
  gap: 10px;
  margin-top: 12px;
  align-items: center;
  flex-wrap: wrap;
}
.btn {
  padding: 7px 14px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-elev-2);
  color: var(--text);
  cursor: pointer;
  font-size: 13px;
}
.btn:hover {
  border-color: rgba(91, 140, 255, 0.55);
}
.btn.danger {
  border-color: rgba(255, 92, 92, 0.45);
  color: #ffb3b3;
}
.btn:disabled {
  opacity: 0.6;
  cursor: default;
}
.msg {
  color: var(--ok);
  font-size: 12.5px;
}

.checks {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.check-item {
  display: grid;
  grid-template-columns: 20px 140px 1fr;
  column-gap: 8px;
  row-gap: 2px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--bg-elev-2);
  font-size: 12.5px;
}
.check-item .mark {
  font-weight: 700;
}
.check-item.ok .mark {
  color: var(--ok);
}
.check-item.bad .mark {
  color: #ff9d9d;
}
.check-item .cvia {
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.check-item .cnote {
  grid-column: 2 / -1;
  color: var(--text-dim);
  font-size: 11.5px;
}

select {
  background: var(--bg-elev-2);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 4px 8px;
}
</style>