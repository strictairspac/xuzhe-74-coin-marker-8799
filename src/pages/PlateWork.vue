<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import SectionHead from '../components/SectionHead.vue'
import DeskEventLog from '../components/DeskEventLog.vue'
import { desk, useDesk } from '../desk/store'
import { formatTime, personaById, roleCan, RELEASE_TARGET } from '../desk/config'
import { reservationLabel, reservationTone } from '../desk/engine'
import type { ActionOutcome, PlateSlot } from '../desk/types'

const app = useDesk()
const state = computed(() => app.state)
const actor = computed(() => personaById(state.value.actorId))
const canPlate = computed(() => roleCan(actor.value.role, 'plate'))

const notice = ref('')
const error = ref('')
function feedback(outcome: ActionOutcome) {
  error.value = outcome.ok ? '' : outcome.error ?? '操作未完成。'
  notice.value = outcome.ok ? outcome.message ?? '操作已完成。' : ''
}

/** 每行版名的本地编辑缓冲 */
const drafts = reactive<Record<number, string>>(
  Object.fromEntries(state.value.slots.map(slot => [slot.page, slot.plateName])),
)
function syncDrafts() {
  for (const slot of state.value.slots) drafts[slot.page] = slot.plateName
}
function saveName(slot: PlateSlot) {
  feedback(desk.renameSlot(slot.page, drafts[slot.page] ?? ''))
  syncDrafts()
}
function clearName(slot: PlateSlot) {
  drafts[slot.page] = ''
  feedback(desk.renameSlot(slot.page, ''))
  syncDrafts()
}
function holdTentative() {
  feedback(desk.applyTentativeHold())
  syncDrafts()
}
function inspect() {
  feedback(desk.runCutoffInspection())
  syncDrafts()
}
function clearRelayout() {
  feedback(desk.clearRelayout())
}

const relayoutSlots = computed(() => state.value.slots.filter(slot => slot.needsRelayout))
const rubbingCode = (slot: PlateSlot) => state.value.rubbings.find(r => r.id === slot.rubbingId)?.code ?? '别页'
</script>

<template>
  <main data-testid="plates-page">
    <SectionHead title="版名版位工作台" hint="排版员只照工作台上的版名留位：版名空着，截稿巡检就把版位让给别页；暂列版名明早还能改，但改名会触发第17、18两页重排。" />

    <section class="rule-strip" aria-label="留位规则">
      <div class="rule-cell">
        <span class="rule-num">规则 01 · 照名留位</span>
        <h3>版名即版位依据</h3>
        <p>排版员按工作台上的版名预留图版位置；版名与拓片判读口径一致，甲已用「平腰·定论」名。</p>
      </div>
      <div class="rule-cell">
        <span class="rule-num">规则 02 · 空名让位</span>
        <h3>空着就把版位让给别页</h3>
        <p>截稿巡检时版名为空的拓片页，版位释放并让给{{ RELEASE_TARGET }}，今晚不再保留。</p>
      </div>
      <div class="rule-cell">
        <span class="rule-num">规则 03 · 暂列可改</span>
        <h3>暂列名明早可改 · 两页重排</h3>
        <p>先用「暂列·待重测」版名保住第17、18页；明早重测后改名，系统立即把两页标记为需重排。</p>
      </div>
    </section>

    <div class="desk-grid" style="grid-template-columns: minmax(0, 1fr)">
      <section class="panel">
        <div class="actions" style="margin-bottom:14px">
          <h2 style="margin:0">今晚工作台版名</h2>
          <StatusPill :tone="state.change.status === 'withdrawn' ? 'neutral' : 'good'">
            换版单 {{ state.change.id }} · {{ state.change.status === 'withdrawn' ? '已撤回（原稿版名）' : '换版进行中' }}
          </StatusPill>
          <div class="section-actions" style="margin-inline-start:auto">
            <AppButton primary data-testid="btn-plate-tentative-hold" :disabled="!canPlate" @click="holdTentative">按当前判读暂列留位</AppButton>
            <AppButton secondary data-testid="btn-plate-inspect" :disabled="!canPlate" @click="inspect">截稿巡检</AppButton>
          </div>
        </div>
        <p v-if="!canPlate" class="form-hint">当前身份「{{ actor.label }}」对版位为只读；请切换到编辑或排版员操作。</p>
        <p v-if="notice" class="notice" role="status" data-testid="plate-notice">{{ notice }}</p>
        <p v-if="error" class="inline-error" role="alert" data-testid="plate-error">{{ error }}</p>

        <div class="table-scroll" style="margin-top:14px">
          <table data-testid="slot-table">
            <thead>
              <tr>
                <th>页码</th><th>拓片</th><th>工作台版名（可编辑）</th><th>留位状态</th><th>重排</th><th>更新时间</th><th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="slot in state.slots" :key="slot.page" :data-testid="`slot-row-${slot.page}`">
                <td><strong>第{{ slot.page }}页</strong></td>
                <td>{{ slot.rubbingId ? `拓片${rubbingCode(slot)}` : '别页补白' }}</td>
                <td>
                  <div v-if="slot.rubbingId" class="slot-name-input">
                    <input
                      v-model="drafts[slot.page]"
                      :aria-label="`第${slot.page}页版名`"
                      :data-testid="`slot-name-input-${slot.page}`"
                      :disabled="!canPlate"
                      placeholder="版名为空则巡检让位"
                    />
                    <AppButton class="small-button" secondary :disabled="!canPlate" :data-testid="`slot-save-${slot.page}`" @click="saveName(slot)">保存版名</AppButton>
                  </div>
                  <span v-else class="form-hint">{{ slot.plateName }}</span>
                </td>
                <td>
                  <StatusPill :tone="reservationTone[slot.reservation]" :data-testid="`slot-status-${slot.page}`">{{ reservationLabel[slot.reservation] }}</StatusPill>
                  <div v-if="slot.reservation === 'released'" class="released-to" style="margin-top:4px" data-testid="slot-released-to">→ {{ slot.releasedTo }}</div>
                </td>
                <td>
                  <span v-if="slot.needsRelayout" class="relayout-flag" :data-testid="`relayout-${slot.page}`">需重排</span>
                  <span v-else class="form-hint">—</span>
                </td>
                <td><small>{{ formatTime(slot.updatedAt, true) }}</small></td>
                <td>
                  <div v-if="slot.rubbingId && canPlate" class="section-actions" style="gap:6px">
                    <AppButton class="small-button" secondary :data-testid="`slot-clear-${slot.page}`" @click="clearName(slot)">清空</AppButton>
                  </div>
                  <span v-else-if="!slot.rubbingId" class="form-hint">让位接收页</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="form-hint" style="margin-top:10px">原稿版名留档：第17页「{{ state.slots[0]?.originalName }}」；第18页「{{ state.slots[1]?.originalName }}」。撤回换版时自动恢复。</p>
      </section>

      <section class="panel" data-testid="relayout-panel">
        <div class="actions">
          <h2 style="margin:0">明早改名影响 · 两页重排</h2>
          <AppButton v-if="relayoutSlots.length" class="secondary" :disabled="!canPlate" data-testid="btn-clear-relayout" @click="clearRelayout">重排完成，清除标记</AppButton>
        </div>
        <div v-if="relayoutSlots.length" class="relayout-alert" data-testid="relayout-alert">
          <p><strong>暂列版名已修改，以下页面必须重新排版：</strong></p>
          <div class="relayout-pages">
            <span v-for="slot in relayoutSlots" :key="slot.page" class="relayout-page-chip" :data-testid="`relayout-page-${slot.page}`">第{{ slot.page }}页 · 拓片{{ rubbingCode(slot) }}</span>
          </div>
          <p class="form-hint">原因：两张拓片共用一条图注，版名与图注判读口径联动；明早重测结论若改变乙的判读，第17、18两页都要重排。</p>
        </div>
        <p v-else class="empty">当前没有重排任务。在第18页暂列版名上直接改名并保存，即可看到「第17、18两页需重排」的联动标记。</p>
      </section>

      <section class="panel">
        <h2>工作台动态</h2>
        <DeskEventLog :events="state.events.slice(0, 10)" />
      </section>
    </div>
  </main>
</template>

<style scoped>
.small-button { min-height: 34px; padding-inline: 12px !important; font-size: 12.5px !important; }
.relayout-alert { margin-top: 12px; border: 1px solid color-mix(in oklch, var(--warn) 45%, var(--line)); background: color-mix(in oklch, var(--warn) 8%, var(--panel)); padding: 16px 18px; }
.relayout-alert p { margin-bottom: 10px; }
.relayout-pages { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.relayout-page-chip { font-weight: 600; font-size: 14px; padding: 7px 14px; border: 1px solid var(--warn); color: var(--warn); background: var(--panel); }
</style>
