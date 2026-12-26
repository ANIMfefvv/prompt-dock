<script setup lang="ts">
import { onMounted, ref } from 'vue'

const info = ref<AppInfo | null>(null)

interface RoadmapItem {
  version: string
  phase: string
  title: string
  status: 'current' | 'next' | 'planned'
}

const roadmap: RoadmapItem[] = [
  { version: 'v0.1.0', phase: 'P0', title: '脚手架（工程骨架 / 打包 / CI / 开源文件）', status: 'current' },
  { version: 'v0.2.0', phase: 'P1', title: '豆包网页驱动 + 核心闭环（优化 / 迭代 / 历史）', status: 'next' },
  { version: 'v0.3.0', phase: 'P2', title: '双向 MCP（本地 HTTP MCP 服务 ↔ 豆包连接器）', status: 'planned' },
  { version: 'v0.4.0', phase: 'P3', title: '全套工作台（模板 / Pro / 变量 / 评测 / 收藏 / 上下文）', status: 'planned' },
  { version: 'v0.5.0', phase: 'P4', title: '图像 / 视频 + 可插拔 Provider（Ark / OpenAI 兼容 / Ollama）', status: 'planned' },
  { version: 'v1.0.0', phase: 'P5', title: 'PromptOptimizer 迁移 + i18n + 公开发布', status: 'planned' },
  { version: 'v1.1.0', phase: 'P6', title: '豆包桌面客户端 UI 自动化 + macOS 预留', status: 'planned' }
]

const statusText: Record<RoadmapItem['status'], string> = {
  current: '当前版本',
  next: '下一版',
  planned: '计划中'
}

onMounted(async () => {
  info.value = await window.promptdock.getAppInfo()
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
      <div class="version-chip">v{{ info?.version ?? '0.1.0' }} · {{ info?.phase ?? 'P0' }} {{ info?.phaseLabel ?? '脚手架' }}</div>
    </header>

    <main class="main">
      <section class="hero">
        <div class="hero-badge">✅ P0 脚手架已就绪</div>
        <h1>工程骨架已跑通，下一版接豆包。</h1>
        <p>
          Electron + Vue 3 + TypeScript + Vite 的最小可运行窗口；已内置安全基线（上下文隔离 / 沙箱 /
          禁用 Node / 新窗与跨源导航拦截），并配好 NSIS 安装包与 GitHub CI / Release 工作流。
        </p>
      </section>

      <section class="grid">
        <div class="card">
          <div class="card-title">运行环境</div>
          <dl class="kv">
            <div><dt>应用版本</dt><dd>{{ info?.version ?? '—' }}</dd></div>
            <div><dt>Electron</dt><dd>{{ info?.electron ?? '—' }}</dd></div>
            <div><dt>Chromium</dt><dd>{{ info?.chromium ?? '—' }}</dd></div>
            <div><dt>Node</dt><dd>{{ info?.node ?? '—' }}</dd></div>
            <div><dt>平台</dt><dd>{{ info?.platform ?? '—' }} · {{ info?.arch ?? '—' }}</dd></div>
          </dl>
        </div>

        <div class="card">
          <div class="card-title">本版包含</div>
          <ul class="checklist">
            <li>pnpm workspace：<code>apps/desktop</code> + <code>packages/core</code></li>
            <li>最小 Electron 窗口 + <code>app:get-info</code> IPC 示例</li>
            <li>electron-builder（NSIS）打包配置</li>
            <li>LICENSE（AGPL-3.0-only）、README、CHANGELOG、CONTRIBUTING、SECURITY</li>
            <li>.github：CI、Release 工作流、Issue / PR 模板</li>
          </ul>
        </div>
      </section>

      <section class="card roadmap">
        <div class="card-title">路线图（一阶段一版本，一版本一文件夹）</div>
        <ul class="roadmap-list">
          <li v-for="item in roadmap" :key="item.version" :class="['roadmap-item', item.status]">
            <span class="roadmap-ver">{{ item.version }}</span>
            <span class="roadmap-phase">{{ item.phase }}</span>
            <span class="roadmap-title">{{ item.title }}</span>
            <span class="roadmap-status">{{ statusText[item.status] }}</span>
          </li>
        </ul>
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
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 28px;
  border-bottom: 1px solid var(--border);
  background: rgba(15, 17, 21, 0.72);
  backdrop-filter: blur(10px);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.logo {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  display: grid;
  place-items: center;
  font-weight: 800;
  letter-spacing: 0.5px;
  color: #fff;
}

.brand-name {
  font-size: 16px;
  font-weight: 700;
}

.brand-cn {
  font-weight: 500;
  color: var(--text-dim);
  margin-left: 2px;
}

.brand-sub {
  font-size: 12px;
  color: var(--text-dim);
}

.version-chip {
  font-size: 12.5px;
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-elev);
  color: var(--text-dim);
}

.main {
  flex: 1;
  overflow: auto;
  padding: 28px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 1080px;
  width: 100%;
  margin: 0 auto;
}

.hero h1 {
  margin: 10px 0 6px;
  font-size: 26px;
  letter-spacing: 0.2px;
}

.hero p {
  margin: 0;
  color: var(--text-dim);
  max-width: 760px;
}

.hero-badge {
  display: inline-block;
  font-size: 12.5px;
  color: var(--ok);
  border: 1px solid rgba(61, 220, 151, 0.35);
  background: rgba(61, 220, 151, 0.08);
  border-radius: 999px;
  padding: 2px 12px;
}

.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}

.card {
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px 20px;
}

.card-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-dim);
  letter-spacing: 0.4px;
  margin-bottom: 12px;
}

.kv {
  margin: 0;
  display: grid;
  gap: 8px;
}

.kv > div {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 6px;
  border-bottom: 1px dashed var(--border);
}

.kv > div:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.kv dt {
  color: var(--text-dim);
}

.kv dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.checklist {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
}

.checklist li::before {
  content: '✓ ';
  color: var(--ok);
}

.roadmap-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 6px;
}

.roadmap-item {
  display: grid;
  grid-template-columns: 74px 40px 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--bg-elev-2);
  color: var(--text-dim);
}

.roadmap-item.current {
  color: var(--text);
  outline: 1px solid rgba(91, 140, 255, 0.55);
  background: rgba(91, 140, 255, 0.1);
}

.roadmap-item.next {
  color: var(--text);
}

.roadmap-ver {
  font-weight: 700;
}

.roadmap-phase {
  font-size: 12px;
  color: var(--text-dim);
}

.roadmap-status {
  font-size: 12px;
}

.roadmap-item.current .roadmap-status {
  color: var(--ok);
}

.roadmap-item.next .roadmap-status {
  color: var(--warn);
}

.footer {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 10px 28px;
  border-top: 1px solid var(--border);
  color: var(--text-dim);
  font-size: 12px;
}

.spacer {
  flex: 1;
}
</style>