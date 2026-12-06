import { RELAYOUT_PAGES, RELEASE_TARGET } from './config'
import type {
  CaptionDraft,
  DeskState,
  PlateSlot,
  Rubbing,
  Verdict,
} from './types'

/** 撤回换版后当前稿件上下文回到原稿；换版进行中为换版稿 */
export function activeManuscript(state: DeskState): 'original' | 'change' {
  return state.change.status === 'withdrawn' ? 'original' : 'change'
}

export function rubbingById(state: DeskState, id: string): Rubbing | undefined {
  return state.rubbings.find(item => item.id === id)
}

export function waitingRetest(state: DeskState, rubbingId: string) {
  return state.retests.find(item => item.rubbingId === rubbingId && item.arrivedAt === null)
}

/** 把草稿按统一口径成文；签发快照与页面预览共用本函数，保证所见即所签 */
export function composeCaption(draft: CaptionDraft, rubbings: Rubbing[]): string {
  const byId = new Map(rubbings.map(item => [item.id, item]))
  const lines: string[] = []
  lines.push(`${draft.code}｜${draft.title}`)
  lines.push(draft.intro)
  for (const id of draft.rubbingIds) {
    const rubbing = byId.get(id)
    const clause = draft.clauses[id] ?? ''
    if (!rubbing) {
      lines.push(clause)
      continue
    }
    const status = rubbing.settlement === 'settled'
      ? `已有定论 · ${rubbing.currentVerdict}`
      : `旧判待重测 · 暂列${rubbing.currentVerdict}`
    lines.push(`◆ 拓片${rubbing.code}（第${rubbing.page}页）【${status}】`)
    lines.push(clause)
  }
  lines.push(draft.outro)
  return lines.join('\n')
}

export function composeCurrentCaption(state: DeskState): string {
  return composeCaption(state.caption, state.rubbings)
}

/** 截稿巡检规则：版名为空的版位一律让位；返回本次将被让位的槽位 */
export function planCutoffInspection(slots: PlateSlot[]): PlateSlot[] {
  return slots.filter(slot => slot.rubbingId !== null && !slot.plateName.trim() && slot.reservation !== 'released')
}

export function buildReleasedSlot(slot: PlateSlot, at: string): PlateSlot {
  return {
    ...slot,
    plateName: '',
    reservation: 'released',
    tentative: false,
    releasedTo: RELEASE_TARGET,
    updatedAt: at,
  }
}

/** 为尚未留位的拓片页生成暂列版名（保留当前判读口径并显式标注暂列） */
export function tentativeNameFor(rubbing: Rubbing): string {
  return `图版${rubbing.page} · 拓片${rubbing.code}（${rubbing.currentVerdict}·暂列待重测）`
}

export function isRelayoutPage(page: number): boolean {
  return (RELAYOUT_PAGES as readonly number[]).includes(page)
}

export interface DeskAdvice {
  tone: 'good' | 'warn' | 'neutral'
  title: string
  detail: string
  target?: string
}

/** 截稿决策建议：把「保位」与「防错排」的条件态势直接讲给编辑 */
export function buildAdvice(state: DeskState): DeskAdvice[] {
  const advice: DeskAdvice[] = []
  const pending = state.rubbings.filter(item => item.settlement === 'pending')
  const settled = state.rubbings.filter(item => item.settlement === 'settled')
  const yiSlot = state.slots.find(slot => slot.page === 18)
  const jiaSlot = state.slots.find(slot => slot.page === 17)
  const manuscript = activeManuscript(state)

  const settledCodes = settled.map(item => `拓片${item.code}`).join('、')
  const pendingCodes = pending.map(item => `拓片${item.code}`).join('、')
  advice.push({
    tone: pending.length === 0 ? 'good' : 'warn',
    title: `${settled.length} 张已有定论 · ${pending.length} 张待重测`,
    detail: [
      settled.length ? `${settledCodes}已改判「${settled[0]?.currentVerdict ?? ''}」并归档依据，可按定论落版。` : '',
      pending.length ? `${pendingCodes}仍为旧判「${pending[0]?.currentVerdict ?? ''}」，重测明早才回，今晚不得当作终稿落版。` : '',
    ].filter(Boolean).join(''),
    target: '/readings',
  })

  if (state.change.status === 'withdrawn') {
    advice.push({
      tone: 'neutral',
      title: '换版已撤回 · 当前归原稿',
      detail: `换版单 ${state.change.id} 已撤回，工作台版名恢复原稿；此刻之后到达的晚到重测记录按规则归入原稿，换版期间的修订与签发记录仍完整保留。`,
      target: '/readings',
    })
  } else if (yiSlot && (yiSlot.reservation === 'open' || !yiSlot.plateName.trim())) {
    advice.push({
      tone: 'warn',
      title: '第18页版名空缺，巡检后版位将让给别页',
      detail: `排版员只照工作台上的版名留位。第18页（拓片乙）版名为空，截稿巡检会把该版位让给${RELEASE_TARGET}；可先用暂列版名保住两页版位，明早重测后再改。`,
      target: '/plates',
    })
  } else if (yiSlot?.reservation === 'released') {
    advice.push({
      tone: 'warn',
      title: '第18页版位已让出',
      detail: `空名巡检后第18页版位已让给${yiSlot.releasedTo ?? RELEASE_TARGET}。仍可重新填入暂列版名申请留位，但会牵动第17、18两页重排。`,
      target: '/plates',
    })
  } else if (yiSlot?.tentative) {
    advice.push({
      tone: 'good',
      title: '已用暂列版名保住第17、18两页版位',
      detail: '暂列名不是终稿：图注保留待核标记以避免错排；明早重测回来后修改暂列版名，系统会把第17、18两页标记为需重排。',
      target: '/plates',
    })
  } else if (jiaSlot?.reservation === 'reserved' && yiSlot?.reservation === 'reserved') {
    advice.push({
      tone: 'good',
      title: '两页均已按版名留位',
      detail: '第17页依甲的定论版名留位，第18页依乙的旧判版名留位。乙尚无定论，建议在图注中保留待核标记，并在重测回来后复核是否需要重排。',
      target: '/captions',
    })
  }

  if (state.slots.some(slot => slot.needsRelayout)) {
    advice.push({
      tone: 'warn',
      title: '两页重排已触发',
      detail: '暂列版名发生修改，第17、18页均被标记「需重排」；重排完成后可在版名版位页清除标记。',
      target: '/plates',
    })
  }

  const batch = state.revisions.find(rev => rev.batchId)
  if (batch) {
    const count = state.revisions.filter(rev => rev.batchId === batch.batchId).length
    advice.push({
      tone: 'good',
      title: `并发修订成组保留（${count} 条判读）`,
      detail: '两人同时提交的不同修订已分别存档、互不覆盖；编辑可在重测依据齐备后采纳其中一条，原始双方判读仍可在判读修订页查到。',
      target: '/readings',
    })
  }

  const lateRetest = state.retests.find(item => item.arrivedAt && item.manuscriptId === 'original')
  if (lateRetest && manuscript === 'original') {
    advice.push({
      tone: 'good',
      title: '晚到重测已归入原稿',
      detail: `拓片${rubbingById(state, lateRetest.rubbingId)?.code ?? ''}的重测记录在撤回换版后到达，已盖章归属原稿（结果：${lateRetest.result ?? '—'}）。`,
      target: '/readings',
    })
  }

  return advice
}

export function verdictTone(verdict: Verdict): 'good' | 'warn' {
  return verdict === '平腰' ? 'good' : 'warn'
}

export const reservationLabel: Record<PlateSlot['reservation'], string> = {
  reserved: '正式留位',
  tentative: '暂列留位',
  open: '版名空缺',
  released: '已让位',
}

export const reservationTone: Record<PlateSlot['reservation'], 'good' | 'warn' | 'neutral'> = {
  reserved: 'good',
  tentative: 'warn',
  open: 'warn',
  released: 'neutral',
}
