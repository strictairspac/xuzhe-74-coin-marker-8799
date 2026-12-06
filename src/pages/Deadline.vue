<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import SectionHead from '../components/SectionHead.vue'
import DeskEventLog from '../components/DeskEventLog.vue'
import { desk, useDesk } from '../desk/store'
import { formatClock, formatTime, personaById, roleCan } from '../desk/config'
import {
  activeManuscript,
  buildAdvice,
  composeCurrentCaption,
  reservationLabel,
  reservationTone,
  verdictTone,
} from '../desk/engine'
import type { ActionOutcome, DeskState } from '../desk/types'

const app = useDesk()
const state = computed<DeskState>(() => app.state)
const actor = computed(() => personaById(state.value.actorId))

const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { now.value = new Date() }, 1000) })
onUnmounted(() => clearInterval(timer))

const clockText = computed(() => formatClock(now.value))
const deadlineDate = computed(() => new Date(state.value.deadlineAt).getTime())
const remainingText = computed(() => {
  const diff = deadlineDate.value - now.value.getTime()
  if (diff <= 0) return '已过截稿时刻，按巡检规则处置空名版位'
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `距今晚截稿还有 ${hours} 小时 ${mins} 分（22:00）`
})

const advice = computed(() => buildAdvice(state.value))
const captionPreview = computed(() => composeCurrentCaption(state.value))
const manuscript = computed(() => activeManuscript(state.value))
const affectedSlots = computed(() => state.value.slots.filter(slot => slot.page === 17 || slot.page === 18))
const canPlate = computed(() => roleCan(actor.value.role, 'plate'))
const canWithdraw = computed(() => roleCan(actor.value.role, 'withdraw'))
const canRevise = computed(() => roleCan(actor.value.role, 'revise'))
const yiWaiting = computed(() => state.value.retests.some(item => item.rubbingId === 'yi' && item.arrivedAt === null))

const notice = ref('')
const error = ref('')
const confirmingWithdraw = ref(false)
const withdrawReason = ref('')

function run(action: () => ActionOutcome) {
  const outcome = action()
  error.value = outcome.ok ? '' : outcome.error ?? '操作未完成。'
  notice.value = outcome.ok ? outcome.message ?? '操作已完成。' : ''
}
const hold = () => run(() => desk.applyTentativeHold())
const inspect = () => run(() => desk.runCutoffInspection())
const receiveYiRetest = () => run(() => desk.receiveRetest({
  rubbingId: 'yi',
  result: '平腰',
  measurement: '透明板转正后复测：引导点归零、币缘半径归一，乙腰段两纹样坐标均落入平腰模板容差，RMS 距离显著缩小。',
}))
function doWithdraw() {
  run(() => desk.withdrawChange(withdrawReason.value))
  if (!error.value && state.value.change.status === 'withdrawn') {
    confirmingWithdraw.value = false
    withdrawReason.value = ''
  }
}
function revisionsOf(rubbingId: string) {
  return state.value.revisions.filter(rev => rev.rubbingId === rubbingId).slice(0, 3)
}
</script>

<template>
  <main data-testid="deadline-page">
    <SectionHead title="截稿总览" hint="图录换版当夜：先看清哪张拓片已有定论，再用暂列版名保住两页版位，同时让待核判读不被错排落版。" />

    <section class="deadline-strip" aria-label="截稿状态">
      <div class="deadline-clock" data-testid="deadline-clock">
        {{ clockText }}
        <small>北京时间 · {{ remainingText }}</small>
      </div>
      <div class="deadline-main">
        <h2>两张拓片共用一条图注 · 换版单 {{ state.change.id }}</h2>
        <p>当前身份：{{ actor.label }}。排版员今晚照工作台上的版名留位；版名空着，截稿巡检即把版位让给别页。</p>
      </div>
      <div class="deadline-tags">
        <span class="context-badge" :class="state.change.status === 'withdrawn' ? 'withdrawn' : 'active'" data-testid="change-status">
          {{ state.change.status === 'withdrawn' ? '换版已撤回 · 归原稿' : '换版进行中 · 换版稿' }}
        </span>
        <span class="context-badge" data-testid="manuscript-context">当前稿件：{{ manuscript === 'original' ? '原稿' : '换版稿' }}</span>
      </div>
    </section>

    <section class="rubbing-cards" aria-label="两张拓片定论状态">
      <article
        v-for="rubbing in state.rubbings"
        :key="rubbing.id"
        class="rubbing-card"
        :class="rubbing.settlement"
        :data-testid="`rubbing-card-${rubbing.id}`"
      >
        <div class="rubbing-head">
          <div class="rubbing-id">
            <span class="rubbing-code">{{ rubbing.code }}</span>
            <div>
              <h2>{{ rubbing.label }} · 第{{ rubbing.page }}页</h2>
              <small>{{ rubbing.title }}</small>
            </div>
          </div>
          <StatusPill :tone="rubbing.settlement === 'settled' ? 'good' : 'warn'" :data-testid="`settlement-${rubbing.id}`">
            {{ rubbing.settlement === 'settled' ? '已有定论' : '旧判 · 重测待回' }}
          </StatusPill>
        </div>

        <div class="verdict-line">
          <template v-if="rubbing.id === 'jia'">
            <span class="verdict-old">上翘</span><span class="verdict-arrow" aria-hidden="true">→</span>
            <span class="verdict-big good" data-testid="verdict-jia">平腰</span>
            <span class="form-hint">已于 {{ formatTime(rubbing.decidedAt) }} 改判</span>
          </template>
          <template v-else>
            <span class="verdict-big warn" data-testid="verdict-yi">{{ rubbing.currentVerdict }}</span>
            <span class="form-hint">乙的旧判是「上翘」</span>
            <span class="retest-eta" data-testid="retest-eta">重测预计 {{ formatTime(state.retests.find(r => r.id === rubbing.waitingRetestId)?.expectedAt) }} 回传</span>
          </template>
        </div>

        <p class="rubbing-basis">{{ rubbing.basis }}</p>

        <div class="rubbing-foot">
          <div class="revision-trail" data-testid="`trail-${rubbing.id}`">
            <div v-for="rev in revisionsOf(rubbing.id)" :key="rev.id" class="trail-row">
              <span class="trail-time">{{ formatTime(rev.at) }}</span>
              <span>{{ rev.authorName }} 判「{{ rev.verdict }}」</span>
              <StatusPill v-if="rev.adopted" tone="good">当前采纳</StatusPill>
              <StatusPill v-else-if="rev.kind === 'concurrent'" tone="warn">并发保留</StatusPill>
              <StatusPill v-else-if="rev.kind === 'retest'" tone="warn">重测</StatusPill>
            </div>
          </div>
          <div class="rubbing-foot-actions">
            <AppButton
              v-if="rubbing.id === 'yi' && yiWaiting"
              class="small-button"
              secondary
              data-testid="btn-deadline-receive-retest"
              :disabled="!canRevise"
              @click="receiveYiRetest"
            >模拟乙的重测明早回传</AppButton>
            <RouterLink class="app-link" :to="rubbing.id === 'yi' ? '/readings' : '/captions'">
              {{ rubbing.id === 'yi' ? '处理乙的重测 →' : '查看共用图注 →' }}
            </RouterLink>
          </div>
        </div>
      </article>
    </section>

    <div class="desk-grid">
      <div class="stack">
        <section class="panel" data-testid="cutoff-actions-panel">
          <div class="actions">
            <h2 style="margin:0">截稿处置</h2>
            <StatusPill :tone="state.slots.some(s => s.needsRelayout) ? 'warn' : 'neutral'">
              {{ state.slots.some(s => s.needsRelayout) ? '两页需重排' : '版位规则待命' }}
            </StatusPill>
          </div>
          <p style="margin:10px 0 14px">
            兼顾<b>保住版位</b>与<b>避免错排</b>：甲已有定论可按新名落版；乙尚无定论时，用显式标注「暂列·待重测」的版名先把第18页版位占住，图注保留待核标记，明早重测回来再改正名。
          </p>
          <div class="section-actions">
            <AppButton primary data-testid="btn-tentative-hold" :disabled="!canPlate" @click="hold">暂列版名留位 · 保住两页</AppButton>
            <AppButton secondary data-testid="btn-cutoff-inspect" :disabled="!canPlate" @click="inspect">执行截稿巡检（空名让位）</AppButton>
            <RouterLink class="app-link" to="/plates">版名版位工作台 →</RouterLink>
          </div>
          <p v-if="notice" class="notice" role="status" data-testid="action-notice">{{ notice }}</p>
          <p v-if="error" class="inline-error" role="alert" data-testid="action-error">{{ error }}</p>

          <div class="slot-mini" data-testid="slot-summary">
            <div v-for="slot in affectedSlots" :key="slot.page" class="slot-mini-row" :data-testid="`slot-mini-${slot.page}`">
              <strong>第{{ slot.page }}页 · 拓片{{ state.rubbings.find(r => r.id === slot.rubbingId)?.code }}</strong>
              <span class="slot-mini-name" :class="{ 'is-empty': !slot.plateName }">{{ slot.plateName || '版名为空' }}</span>
              <StatusPill :tone="reservationTone[slot.reservation]" data-testid="slot-status">{{ reservationLabel[slot.reservation] }}</StatusPill>
              <span v-if="slot.needsRelayout" class="relayout-flag" data-testid="relayout-flag">需重排两页</span>
              <span v-if="slot.reservation === 'released'" class="released-to">已让给{{ slot.releasedTo }}</span>
            </div>
          </div>

          <div class="withdraw-zone" data-testid="withdraw-zone">
            <AppButton v-if="state.change.status === 'active'" secondary data-testid="btn-withdraw-change" :disabled="!canWithdraw" @click="confirmingWithdraw = true">撤回换版</AppButton>
            <span v-if="state.change.status === 'active' && !canWithdraw" class="form-hint" style="align-self:center">仅编辑可撤回换版</span>
            <div v-if="confirmingWithdraw" class="confirm-box" data-testid="withdraw-confirm">
              <p><strong>确认撤回换版单 {{ state.change.id }}？</strong>撤回后第17、18页恢复原稿版名与上下文；<b>晚到的重测记录仍归原稿</b>，双方修订与已签发图注不会被删除。</p>
              <label class="field"><span>撤回原因（可选）</span><input v-model="withdrawReason" placeholder="例如：截稿前决定仍按原稿出版" data-testid="withdraw-reason" /></label>
              <div class="section-actions">
                <AppButton primary data-testid="withdraw-confirm-btn" @click="doWithdraw">确认撤回换版</AppButton>
                <AppButton secondary data-testid="withdraw-cancel" @click="confirmingWithdraw = false">取消</AppButton>
              </div>
            </div>
            <p v-else-if="state.change.status === 'withdrawn'" class="notice" data-testid="withdrawn-banner">
              换版已于 {{ formatTime(state.change.withdrawnAt, true) }} 撤回{{ state.change.withdrawReason ? `（${state.change.withdrawReason}）` : '' }}；当前按原稿作业，晚到重测归原稿。
            </p>
          </div>
        </section>

        <section class="panel">
          <div class="actions">
            <h2 style="margin:0">共用图注 · 当前草稿成文</h2>
            <RouterLink class="app-link" to="/captions" data-testid="link-caption-archive">编辑与签发档案 →</RouterLink>
          </div>
          <pre class="caption-sheet" data-testid="deadline-caption-preview">{{ captionPreview }}</pre>
        </section>
      </div>

      <div class="stack">
        <section class="panel">
          <h2>截稿建议</h2>
          <div class="advice-list" data-testid="advice-list">
            <div v-for="(item, index) in advice" :key="index" class="advice-item" :class="item.tone">
              <div>
                <h3>{{ item.title }}</h3>
                <p>{{ item.detail }}</p>
                <RouterLink v-if="item.target" class="app-link advice-link" :to="item.target">前往处理 →</RouterLink>
              </div>
            </div>
          </div>
        </section>
        <section class="panel">
          <h2>操作留痕</h2>
          <DeskEventLog :events="state.events" :limit="8" />
        </section>
      </div>
    </div>
  </main>
</template>

<style scoped>
.revision-trail { display: grid; gap: 4px; }
.trail-row { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--muted); flex-wrap: wrap; }
.trail-time { font-family: var(--code); font-size: 11.5px; }
.slot-mini { margin-top: 16px; border-top: 1px solid var(--line); padding-top: 14px; display: grid; gap: 9px; }
.slot-mini-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 13.5px; }
.slot-mini-name { color: var(--fg); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 340px; }
.slot-mini-name.is-empty { color: var(--warn); font-weight: 600; }
.withdraw-zone { margin-top: 18px; padding-top: 16px; border-top: 1px dashed var(--line); }
.advice-link { display: inline-block; margin-top: 7px; font-size: 13px; }
.rubbing-foot-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.small-button { min-height: 32px; padding-inline: 12px !important; font-size: 12.5px !important; }
@media (max-width: 720px) {
  .slot-mini-name { max-width: 100%; white-space: normal; }
}
</style>
