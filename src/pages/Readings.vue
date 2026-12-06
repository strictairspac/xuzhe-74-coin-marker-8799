<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import SectionHead from '../components/SectionHead.vue'
import { desk, useDesk } from '../desk/store'
import { formatTime, personaById, roleCan } from '../desk/config'
import { activeManuscript, verdictTone } from '../desk/engine'
import { VERDICTS } from '../desk/types'
import type { ActionOutcome, RoleId, Verdict } from '../desk/types'

const app = useDesk()
const state = computed(() => app.state)
const actor = computed(() => personaById(state.value.actorId))
const canRevise = computed(() => roleCan(actor.value.role, 'revise'))

const selectedId = ref<'jia' | 'yi'>('yi')
const form = reactive<{ rubbingId: 'jia' | 'yi'; verdict: Verdict; note: string; result: Verdict; measurement: string }>({
  rubbingId: 'yi',
  verdict: '平腰',
  note: '',
  result: '平腰',
  measurement: '透明板转正后复测：引导点归零、币缘半径归一，乙腰段两纹样坐标均落在平腰模板容差内，RMS 距离由 0.18 降至 0.07。',
})
watch(() => form.rubbingId, value => { selectedId.value = value })

const revNotice = ref('')
const revError = ref('')
const retestNotice = ref('')
const retestError = ref('')
function revFeedback(outcome: ActionOutcome) {
  revError.value = outcome.ok ? '' : outcome.error ?? '操作未完成。'
  revNotice.value = outcome.ok ? outcome.message ?? '操作已完成。' : ''
}
function retestFeedback(outcome: ActionOutcome) {
  retestError.value = outcome.ok ? '' : outcome.error ?? '操作未完成。'
  retestNotice.value = outcome.ok ? outcome.message ?? '操作已完成。' : ''
}

const selectedRubbing = computed(() => state.value.rubbings.find(item => item.id === selectedId.value)!)
const visibleRevisions = computed(() =>
  state.value.revisions.filter(rev => rev.rubbingId === selectedId.value),
)
const batchGroup = computed(() => {
  const batchId = visibleRevisions.value.find(rev => rev.batchId)?.batchId
  return batchId ? visibleRevisions.value.filter(rev => rev.batchId === batchId) : []
})
const waitingRetest = computed(() =>
  state.value.retests.find(item => item.rubbingId === selectedId.value && item.arrivedAt === null),
)
const selectedRetests = computed(() => state.value.retests.filter(item => item.rubbingId === selectedId.value))
const manuscript = computed(() => activeManuscript(state.value))

function roleLabel(role: RoleId | 'system'): string {
  if (role === 'system') return '重测系统'
  return { editor: '编辑', reviewer: '复核员', typesetter: '排版员', visitor: '访客' }[role]
}

function submitRevision() {
  revFeedback(desk.submitRevision({ rubbingId: form.rubbingId, verdict: form.verdict, note: form.note }))
  if (!revError.value) form.note = ''
}
function concurrent() {
  revFeedback(desk.submitConcurrentBatch('yi'))
  selectedId.value = 'yi'
  form.rubbingId = 'yi'
}
function adopt(id: string) {
  revFeedback(desk.adoptRevision(id))
}
function receiveRetest() {
  retestFeedback(desk.receiveRetest({ rubbingId: selectedId.value, result: form.result, measurement: form.measurement }))
}
</script>

<template>
  <main data-testid="readings-page">
    <SectionHead title="判读修订" hint="每张拓片的判读只增不改：旧判、改判、重测与两人同时提交的不同修订全部保留；当前采纳结论与历史判读分开管理。" />

    <div class="desk-grid">
      <div class="stack">
        <section class="panel">
          <div class="rubbing-tabs" role="tablist" aria-label="选择拓片">
            <button
              v-for="rubbing in state.rubbings"
              :key="rubbing.id"
              class="rubbing-tab"
              :class="{ active: selectedId === rubbing.id }"
              :aria-pressed="selectedId === rubbing.id"
              :data-testid="`rubbing-tab-${rubbing.id}`"
              @click="selectedId = rubbing.id as 'jia' | 'yi'"
            >
              <span class="tab-code">{{ rubbing.code }}</span>
              <span class="tab-text">拓片{{ rubbing.code }} · 第{{ rubbing.page }}页</span>
              <StatusPill :tone="rubbing.settlement === 'settled' ? 'good' : 'warn'">{{ rubbing.settlement === 'settled' ? '已有定论' : '待重测' }}</StatusPill>
            </button>
          </div>

          <div v-if="batchGroup.length" class="batch-frame" data-testid="batch-frame">
            <h3>⚠ 两人同时提交不同修订 · 双方判读均已保留</h3>
            <p>
              同批 {{ batchGroup.length }} 条判读结论不一致（{{ batchGroup.map(rev => `${rev.authorName}「${rev.verdict}」`).join('；') }}）。
              系统按只增日志成组留存，没有后提交覆盖先提交；编辑可凭重测依据采纳其中一条，两条原始判读仍可在此查到。
            </p>
          </div>

          <div class="actions" style="margin-bottom:12px">
            <h2 style="margin:0">拓片{{ selectedRubbing.code }}的判读历史</h2>
            <StatusPill :tone="selectedRubbing.settlement === 'settled' ? 'good' : 'warn'" data-testid="selected-settlement">
              当前采纳：{{ selectedRubbing.currentVerdict }} · {{ selectedRubbing.settlement === 'settled' ? '已有定论' : '旧判待重测' }}
            </StatusPill>
          </div>

          <div class="revision-list" data-testid="revision-list">
            <article
              v-for="rev in visibleRevisions"
              :key="rev.id"
              class="revision-item"
              :class="{ 'is-adopted': rev.adopted }"
              :data-testid="`revision-item-${rev.id}`"
            >
              <div class="revision-top">
                <span class="revision-author" data-testid="revision-author">{{ rev.authorName }}</span>
                <span class="revision-role">{{ roleLabel(rev.role) }}</span>
                <span class="revision-verdict" :style="{ color: rev.verdict === '平腰' ? 'var(--good)' : 'var(--warn)' }" data-testid="revision-verdict">{{ rev.verdict }}</span>
                <StatusPill v-if="rev.adopted" tone="good">当前采纳</StatusPill>
                <StatusPill v-else-if="rev.kind === 'concurrent'" tone="warn">并发 · 双方保留</StatusPill>
                <StatusPill v-else-if="rev.kind === 'retest'" tone="warn">重测记录</StatusPill>
                <StatusPill v-else-if="rev.kind === 'regrade'" tone="good">改判</StatusPill>
                <StatusPill v-else-if="rev.kind === 'initial'" tone="neutral">初判</StatusPill>
                <span class="revision-time">{{ formatTime(rev.at, true) }}</span>
              </div>
              <p class="revision-note" data-testid="revision-note">{{ rev.note }}</p>
              <div v-if="!rev.adopted && canRevise" class="section-actions">
                <AppButton class="small-button" secondary :data-testid="`adopt-${rev.id}`" @click="adopt(rev.id)">采纳为当前定论</AppButton>
              </div>
            </article>
            <p v-if="!visibleRevisions.length" class="empty">这张拓片还没有判读记录。</p>
          </div>
        </section>
      </div>

      <div class="stack">
        <section class="panel">
          <h2>提交判读修订</h2>
          <p class="form-hint">以当前演示身份「{{ actor.label }}」提交。想演练两个人各自提交：在右上角切换身份后分别提交不同结论即可，两条都会保留。</p>
          <form class="form-grid" data-testid="revision-form" @submit.prevent="submitRevision">
            <label class="field"><span>目标拓片</span>
              <select v-model="form.rubbingId" data-testid="revision-rubbing">
                <option value="jia">拓片甲（第17页 · 当前平腰）</option>
                <option value="yi">拓片乙（第18页 · 旧判上翘）</option>
              </select>
            </label>
            <label class="field"><span>判读结论</span>
              <select v-model="form.verdict" data-testid="revision-verdict-select">
                <option v-for="value in VERDICTS" :key="value" :value="value">{{ value }}</option>
              </select>
            </label>
            <label class="field form-wide"><span>判读依据 / 说明（可留空）</span>
              <textarea v-model="form.note" rows="3" data-testid="revision-note-input" placeholder="例如：归一化后腰段两处纹样坐标一致，未见上翘弧势……"></textarea>
            </label>
            <div class="form-wide section-actions">
              <AppButton primary type="submit" data-testid="btn-submit-revision" :disabled="!canRevise">提交修订并留存</AppButton>
              <AppButton secondary data-testid="btn-concurrent-batch" :disabled="!canRevise" @click="concurrent">模拟两人同时提交</AppButton>
            </div>
            <p v-if="revNotice" class="notice" role="status" data-testid="readings-notice">{{ revNotice }}</p>
            <p v-if="revError" class="inline-error" role="alert" data-testid="readings-error">{{ revError }}</p>
            <p v-if="!canRevise" class="form-hint">访客身份只读，请在右上角切换为编辑或复核员。</p>
            <p class="form-hint">「模拟两人同时提交」固定为拓片乙：林晚提交「平腰」、周衡提交「上翘」，同一时刻成组保留。</p>
          </form>
        </section>

        <section class="panel" data-testid="retest-panel">
          <h2>重测回传与归属</h2>
          <p class="form-hint">当前稿件上下文：<b data-testid="retest-context">{{ manuscript === 'original' ? '原稿' : '换版稿' }}</b>。重测记录到达时按此上下文盖章——撤回换版后到达的晚到重测仍归原稿。</p>

          <div v-if="waitingRetest" class="form-grid" style="margin-top:12px">
            <p class="form-hint form-wide" data-testid="waiting-retest-info">
              拓片{{ selectedRubbing.code }}的重测已登记：{{ formatTime(waitingRetest.orderedAt) }} 送出，预计 {{ formatTime(waitingRetest.expectedAt) }} 回传。
            </p>
            <label class="field"><span>重测结论</span>
              <select v-model="form.result" data-testid="retest-result">
                <option value="平腰">平腰（改判）</option>
                <option value="上翘">上翘（维持旧判）</option>
              </select>
            </label>
            <label class="field"><span>测量要点</span>
              <input v-model="form.measurement" data-testid="retest-measurement" />
            </label>
            <div class="form-wide">
              <AppButton primary data-testid="btn-receive-retest" :disabled="!canRevise" @click="receiveRetest">登记晚到重测回传</AppButton>
            </div>
            <p v-if="retestNotice" class="notice" role="status" data-testid="retest-notice">{{ retestNotice }}</p>
            <p v-if="retestError" class="inline-error" role="alert" data-testid="retest-error">{{ retestError }}</p>
          </div>
          <p v-else class="form-hint" style="margin-top:10px">拓片{{ selectedRubbing.code }}的重测记录已回传登记，可在下方查看归属并采纳其判读。</p>

          <h3 style="margin-top:18px">重测记录台账</h3>
          <div class="retest-list" data-testid="retest-record-list">
            <article v-for="rt in selectedRetests" :key="rt.id" class="retest-item" :data-testid="`retest-record-${rt.id}`">
              <div class="retest-head">
                <strong>拓片{{ selectedRubbing.code }} · {{ rt.id.slice(-6) }}</strong>
                <span class="retest-time">送出 {{ formatTime(rt.orderedAt) }} / 预计 {{ formatTime(rt.expectedAt) }}</span>
              </div>
              <div v-if="!rt.arrivedAt" class="section-actions" style="margin-top:8px">
                <StatusPill tone="warn" data-testid="retest-pending-badge">重测待回（明早）</StatusPill>
              </div>
              <div v-else class="retest-arrived">
                <div class="section-actions">
                  <StatusPill :tone="verdictTone(rt.result!)" data-testid="retest-result-badge">重测结论：{{ rt.result }}</StatusPill>
                  <StatusPill :tone="rt.manuscriptId === 'original' ? 'good' : 'neutral'" data-testid="retest-manuscript-badge">
                    归属：{{ rt.manuscriptId === 'original' ? '原稿' : '换版稿' }}
                  </StatusPill>
                </div>
                <p class="retest-measurement">{{ rt.measurement }}</p>
                <small>到达时间 {{ formatTime(rt.arrivedAt, true) }}</small>
              </div>
            </article>
            <p v-if="!selectedRetests.length" class="empty">该拓片暂无重测记录。</p>
          </div>
        </section>
      </div>
    </div>
  </main>
</template>

<style scoped>
.rubbing-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
.rubbing-tab { display: flex; align-items: center; gap: 10px; padding: 12px 14px; background: var(--bg); border: 1px solid var(--line); color: var(--fg); text-align: left; flex-wrap: wrap; }
.rubbing-tab.active { border-color: var(--accent); border-left: 4px solid var(--accent); padding-left: 11px; background: var(--panel-strong); }
.tab-code { width: 30px; height: 30px; display: grid; place-items: center; background: var(--accent); color: var(--inverse); font-weight: 600; }
.tab-text { font-weight: 600; font-size: 14.5px; }
.small-button { min-height: 32px; padding-inline: 12px !important; font-size: 12.5px !important; }
.retest-list { display: grid; gap: 10px; margin-top: 8px; }
.retest-item { border: 1px solid var(--line); background: var(--bg); padding: 12px 14px; display: grid; gap: 6px; }
.retest-head { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 13.5px; }
.retest-time { font-family: var(--code); font-size: 11.5px; color: var(--muted); }
.retest-measurement { margin: 4px 0 0; font-size: 13px; color: var(--muted); line-height: 1.6; }
@media (max-width: 720px) {
  .rubbing-tabs { grid-template-columns: minmax(0, 1fr); }
}
</style>
