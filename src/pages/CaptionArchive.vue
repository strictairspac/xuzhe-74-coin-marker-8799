<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import SectionHead from '../components/SectionHead.vue'
import { desk, useDesk } from '../desk/store'
import { formatTime, personaById, roleCan } from '../desk/config'
import { composeCaption } from '../desk/engine'
import { exportArchive, exportIssue } from '../desk/export'
import type { ActionOutcome, CaptionDraft, CaptionIssue } from '../desk/types'

const app = useDesk()
const state = computed(() => app.state)
const actor = computed(() => personaById(state.value.actorId))
const canIssue = computed(() => roleCan(actor.value.role, 'issue'))
const pendingCount = computed(() => state.value.rubbings.filter(item => item.settlement === 'pending').length)

const draft = reactive<CaptionDraft>(structuredClone(state.value.caption))
function syncDraft() {
  const fresh = structuredClone(state.value.caption)
  draft.title = fresh.title
  draft.code = fresh.code
  draft.intro = fresh.intro
  draft.outro = fresh.outro
  draft.version = fresh.version
  draft.updatedAt = fresh.updatedAt
  draft.rubbingIds = fresh.rubbingIds
  draft.clauses = { ...fresh.clauses }
}
watch(() => state.value.caption.updatedAt, syncDraft)

function toDraft(): CaptionDraft {
  return {
    id: draft.id,
    code: draft.code,
    title: draft.title,
    rubbingIds: [...draft.rubbingIds] as [string, string],
    intro: draft.intro,
    clauses: { ...draft.clauses },
    outro: draft.outro,
    version: draft.version,
    updatedAt: draft.updatedAt,
  }
}

const preview = computed(() => composeCaption(toDraft(), state.value.rubbings))
const note = ref('')
const notice = ref('')
const error = ref('')
function feedback(outcome: ActionOutcome) {
  error.value = outcome.ok ? '' : outcome.error ?? '操作未完成。'
  notice.value = outcome.ok ? outcome.message ?? '操作已完成。' : ''
}
function saveDraft() {
  feedback(desk.saveCaptionDraft(toDraft()))
}
function issue() {
  const saved = desk.saveCaptionDraft(toDraft())
  if (!saved.ok) {
    error.value = saved.error ?? '草稿保存失败。'
    notice.value = ''
    return
  }
  const outcome = desk.issueCaption(note.value)
  feedback(outcome)
  if (outcome.ok && outcome.id) {
    selectedId.value = outcome.id
    note.value = ''
  }
}

const query = ref('')
const filteredIssues = computed<CaptionIssue[]>(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return state.value.issues
  return state.value.issues.filter(issue =>
    issue.text.toLowerCase().includes(keyword)
    || issue.issuedBy.toLowerCase().includes(keyword)
    || `v${issue.seq}`.includes(keyword)
    || issue.note.toLowerCase().includes(keyword),
  )
})
const selectedId = ref<string>(state.value.issues[0]?.id ?? '')
const selectedIssue = computed<CaptionIssue | undefined>(
  () => state.value.issues.find(issue => issue.id === selectedId.value) ?? state.value.issues[0],
)
watch(() => state.value.issues.length, () => {
  if (!selectedIssue.value) selectedId.value = state.value.issues[0]?.id ?? ''
})
function plateNameFor(issue: CaptionIssue, page: number) {
  return issue.slots.find(slot => slot.page === page)?.plateName ?? '—'
}
</script>

<template>
  <main data-testid="captions-page">
    <SectionHead title="图注档案" hint="两张拓片共用一条图注。签发即固化为不可变全文快照：已经签发的图注始终能按原样查到、导出；之后改草稿、采纳新判读或撤回换版，都不会改动存档原文。" />

    <div class="desk-grid">
      <div class="stack">
        <section class="panel" data-testid="caption-editor-panel">
          <div class="actions">
            <h2 style="margin:0">共用图注草稿 · {{ state.caption.code }}</h2>
            <StatusPill :tone="pendingCount ? 'warn' : 'good'" data-testid="caption-pending-count">
              {{ pendingCount ? `${pendingCount} 张拓片待重测，图注须保留待核标记` : '两张拓片均已有定论' }}
            </StatusPill>
          </div>
          <form class="form-grid" style="margin-top:14px" @submit.prevent="issue">
            <label class="field form-wide"><span>图注标题</span>
              <input v-model="draft.title" data-testid="caption-title" :disabled="!canIssue" />
            </label>
            <label class="field form-wide"><span>引言</span>
              <textarea v-model="draft.intro" rows="2" data-testid="caption-intro" :disabled="!canIssue"></textarea>
            </label>
            <label
              v-for="id in draft.rubbingIds"
              :key="id"
              class="field form-wide"
            >
              <span>
                拓片{{ state.rubbings.find(r => r.id === id)?.code }}分句
                <small>第{{ state.rubbings.find(r => r.id === id)?.page }}页 · 当前判读 {{ state.rubbings.find(r => r.id === id)?.currentVerdict }}</small>
              </span>
              <textarea v-model="draft.clauses[id]" rows="3" :data-testid="`caption-clause-${id}`" :disabled="!canIssue"></textarea>
            </label>
            <label class="field form-wide"><span>结尾说明</span>
              <textarea v-model="draft.outro" rows="2" data-testid="caption-outro" :disabled="!canIssue"></textarea>
            </label>
            <label class="field form-wide"><span>签发说明（可选）</span>
              <input v-model="note" placeholder="例如：截稿暂用签发，乙待明早重测" data-testid="issue-note" :disabled="!canIssue" />
            </label>
            <div class="form-wide section-actions">
              <AppButton class="secondary" data-testid="btn-save-caption-draft" :disabled="!canIssue" @click="saveDraft">保存草稿</AppButton>
              <AppButton primary type="submit" data-testid="btn-issue-caption" :disabled="!canIssue">签发图注并原样归档</AppButton>
              <AppButton class="secondary" data-testid="btn-export-archive" @click="exportArchive(state)">导出全部档案 JSON</AppButton>
            </div>
            <p v-if="notice" class="notice" role="status" data-testid="caption-notice">{{ notice }}</p>
            <p v-if="error" class="inline-error" role="alert" data-testid="caption-error">{{ error }}</p>
            <p v-if="!canIssue" class="form-hint">当前身份「{{ actor.label }}」不能签发；请切换到编辑或复核员。</p>
          </form>

          <h3 style="margin:18px 0 8px">签发前成文预览（与签发存档逐字一致）</h3>
          <pre class="caption-sheet" data-testid="caption-preview">{{ preview }}</pre>
        </section>
      </div>

      <div class="stack">
        <section class="panel">
          <div class="actions">
            <h2 style="margin:0">已签发图注</h2>
            <span class="seal-badge" data-testid="archive-count">{{ state.issues.length }} 份原样存档</span>
          </div>
          <input v-model="query" placeholder="按全文关键词 / 签发人 / 版本检索，如「上翘」「周衡」「v1」" data-testid="issue-search" style="margin:12px 0" />
          <div class="issue-list" data-testid="caption-issue-list">
            <button
              v-for="issue in filteredIssues"
              :key="issue.id"
              type="button"
              class="issue-choice"
              :aria-pressed="selectedIssue?.id === issue.id"
              :data-testid="`issue-choice-${issue.seq}`"
              @click="selectedId = issue.id"
            >
              <strong>图注 v{{ issue.seq }} · {{ issue.provisional ? '截稿暂用（待重测）' : '正式签发' }}</strong>
              <small>{{ formatTime(issue.issuedAt, true) }} · {{ issue.issuedBy }}</small>
              <small>{{ issue.text.split('\n')[0] }}</small>
            </button>
            <p v-if="!filteredIssues.length" class="empty">没有匹配的签发记录。</p>
          </div>
        </section>

        <section v-if="selectedIssue" class="panel" data-testid="issue-detail">
          <div class="actions">
            <h2 style="margin:0">v{{ selectedIssue.seq }} 按原样查阅</h2>
            <span class="seal-badge">已签发 · 原文锁定</span>
          </div>
          <div class="issue-detail-meta">
            <span data-testid="issue-meta">{{ formatTime(selectedIssue.issuedAt, true) }} · {{ selectedIssue.issuedBy }}</span>
            <StatusPill :tone="selectedIssue.manuscriptId === 'original' ? 'good' : 'neutral'" data-testid="issue-manuscript-badge">
              签发上下文：{{ selectedIssue.manuscriptId === 'original' ? '原稿' : '换版稿' }}
            </StatusPill>
            <AppButton class="small-button" secondary data-testid="btn-export-issue" @click="exportIssue(selectedIssue)">导出该凭证</AppButton>
          </div>
          <p v-if="selectedIssue.note" class="signed-note" data-testid="issue-note-text">{{ selectedIssue.note }}</p>
          <pre class="caption-sheet immutable" data-testid="issued-caption-text">{{ selectedIssue.text }}</pre>
          <h3 style="margin:16px 0 8px">签发时判读与版名快照</h3>
          <div class="table-scroll">
            <table data-testid="issue-snapshot-table">
              <thead><tr><th>拓片</th><th>页码</th><th>当时判读</th><th>定论状态</th><th>当时版名</th></tr></thead>
              <tbody>
                <tr v-for="reading in selectedIssue.readings" :key="reading.rubbingId">
                  <td>拓片{{ reading.code }}</td>
                  <td>第{{ reading.page }}页</td>
                  <td :style="{ color: reading.verdict === '平腰' ? 'var(--good)' : 'var(--warn)', fontWeight: 600 }">{{ reading.verdict }}</td>
                  <td>{{ reading.settlement === 'settled' ? '已有定论' : '待重测' }}</td>
                  <td>{{ plateNameFor(selectedIssue, reading.page) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </main>
</template>
