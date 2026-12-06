<script setup lang="ts">
import { formatTime } from '../desk/config'
import type { DeskEvent } from '../desk/types'

defineProps<{ events: DeskEvent[]; limit?: number }>()

const kindLabel: Record<DeskEvent['kind'], string> = {
  info: '记录',
  revise: '判读',
  plate: '版位',
  issue: '签发',
  change: '换版',
  retest: '重测',
}
</script>

<template>
  <ol class="event-log" data-testid="event-log">
    <li v-for="event in (limit ? events.slice(0, limit) : events)" :key="event.id" class="event-item" :data-kind="event.kind">
      <span class="event-dot" aria-hidden="true" />
      <div class="event-body">
        <div class="event-meta"><StatusPill :tone="event.kind === 'retest' || event.kind === 'change' ? 'warn' : event.kind === 'issue' ? 'neutral' : 'good'">{{ kindLabel[event.kind] }}</StatusPill><time :datetime="event.at">{{ formatTime(event.at, true) }}</time></div>
        <p>{{ event.text }}</p>
      </div>
    </li>
  </ol>
  <p v-if="!events.length" class="empty">暂无操作记录。</p>
</template>
