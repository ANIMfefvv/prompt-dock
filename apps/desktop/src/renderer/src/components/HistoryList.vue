<script setup lang="ts">
const props = defineProps<{
  items: HistoryRow[]
  activeId: string | null
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'remove', id: string): void
}>()

const STATUS_MARK: Record<HistoryStatus, string> = {
  running: '…',
  done: '✓',
  error: '!',
  cancelled: '⊘'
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
    <button class="new-btn" @click="emit('select', '')">＋ 新建优化</button>

    <div v-if="items.length === 0" class="empty">还没有历史记录</div>

    <ul v-else class="list">
      <li
        v-for="h in items"
        :key="h.id"
        class="item"
        :class="{ active: h.id === activeId, ['st-' + h.status]: true }"
        @click="emit('select', h.id)"
      >
        <div class="row1">
          <span class="kind">{{ h.kind === 'iterate' ? '迭代' : '优化' }}</span>
          <span class="status">{{ STATUS_MARK[h.status] ?? '' }} {{ h.status }}</span>
          <span class="time">{{ timeOf(h.createdAt) }}</span>
          <button class="del" title="删除这条记录" @click.stop="emit('remove', h.id)">✕</button>
        </div>
        <div class="title">{{ titleOf(h) }}</div>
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
  width: 100%;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px dashed rgba(91, 140, 255, 0.55);
  background: rgba(91, 140, 255, 0.08);
  color: var(--text);
  cursor: pointer;
  font-size: 13.5px;
}
.new-btn:hover {
  background: rgba(91, 140, 255, 0.16);
}

.empty {
  color: var(--text-dim);
  font-size: 12.5px;
  text-align: center;
  padding: 18px 0;
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.item {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: var(--bg-elev-2);
  cursor: pointer;
}
.item:hover {
  border-color: var(--border);
}
.item.active {
  border-color: rgba(91, 140, 255, 0.65);
  background: rgba(91, 140, 255, 0.12);
}

.row1 {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--text-dim);
}
.kind {
  color: var(--text);
  font-size: 11.5px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--border);
}
.item.st-run .status {
  color: var(--warn);
}
.item.st-done .status {
  color: var(--ok);
}
.item.st-error .status {
  color: #ff9d9d;
}
.time {
  margin-left: auto;
}
.del {
  border: none;
  background: transparent;
  color: var(--text-dim);
  cursor: pointer;
  font-size: 11px;
  padding: 0 2px;
  opacity: 0;
}
.item:hover .del {
  opacity: 0.8;
}
.del:hover {
  color: #ff9d9d;
}

.title {
  margin-top: 3px;
  font-size: 12.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text);
}
</style>