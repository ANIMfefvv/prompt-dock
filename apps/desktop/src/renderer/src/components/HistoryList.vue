<script setup lang="ts">
const props = defineProps<{
  items: HistoryRow[]
  activeId: string | null
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'remove', id: string): void
}>()

const STATUS_DOT: Record<HistoryStatus, string> = {
  running: 'warn',
  done: 'ok',
  error: 'bad',
  cancelled: ''
}

const KIND_TEXT: Record<string, string> = {
  optimize: '优化',
  iterate: '迭代',
  evaluate: '评测',
  rewrite: '改写',
  compare: '对比',
  'extract-variables': '提取变量',
  'image-prompt': '图像提示词',
  'video-prompt': '视频提示词'
}

function titleOf(h: HistoryRow): string {
  const t = h.kind === 'iterate' ? h.feedback || h.input : h.input
  return t.replace(/\s+/g, ' ').trim().slice(0, 42) || '（空）'
}

function timeOf(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  return `${d.getMonth() + 1}/${d.getDate()} ${d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
}
</script>

<template>
  <div class="hist">
    <button class="new-btn" @click="emit('select', '')">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
        <path d="M12 5v14M5 12h14" />
      </svg>
      新建优化
    </button>

    <div v-if="items.length === 0" class="empty">
      <div class="empty-title">还没有历史记录</div>
      <div class="empty-sub">每次优化 / 迭代都会自动存在本机</div>
    </div>

    <ul v-else class="list">
      <li
        v-for="h in items"
        :key="h.id"
        class="item"
        :class="{ active: h.id === activeId }"
        @click="emit('select', h.id)"
      >
        <div class="title">{{ titleOf(h) }}</div>
        <div class="sub">
          <span class="dot" :class="STATUS_DOT[h.status]" />
          <span class="kind">{{ KIND_TEXT[h.kind] ?? h.kind }}</span>
          <span class="time">{{ timeOf(h.createdAt) }}</span>
          <button class="icon-btn del" title="删除这条记录" @click.stop="emit('remove', h.id)">
            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.hist {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  height: 100%;
}

.new-btn {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 12px;
  border-radius: 10px;
  border: none;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;
  flex-shrink: 0;
}
.new-btn:hover {
  background: var(--accent-ring);
}

.empty {
  padding: 26px 6px 10px;
  text-align: center;
}
.empty-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-dim);
}
.empty-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--text-tertiary);
}

.list {
  list-style: none;
  margin: 0 -4px;
  padding: 0 4px;
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.item {
  padding: 8px 10px 7px;
  border-radius: 10px;
  cursor: pointer;
  transition: background 0.12s ease;
}
.item:hover {
  background: var(--bg-hover);
}
.item.active {
  background: var(--accent-soft);
}
.item.active .title {
  color: var(--accent);
}

.title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sub {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--text-tertiary);
}
.kind {
  color: var(--text-dim);
}
.time {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}
.del {
  width: 20px;
  height: 20px;
  opacity: 0;
  transition: opacity 0.12s ease, background 0.12s ease, color 0.12s ease;
}
.item:hover .del {
  opacity: 0.9;
}
.del:hover {
  color: var(--danger);
  background: var(--danger-soft);
}
</style>