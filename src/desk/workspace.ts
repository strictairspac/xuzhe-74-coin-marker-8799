import { createSeedState } from './seed'
import { clearDeskState, readDeskState, writeDeskState } from './storage'
import { personaById, roleCan, uid, RELAYOUT_PAGES, RELEASE_TARGET } from './config'
import {
  activeManuscript,
  buildReleasedSlot,
  composeCaption,
  planCutoffInspection,
  tentativeNameFor,
} from './engine'
import type {
  ActionOutcome,
  CaptionDraft,
  DeskEvent,
  DeskState,
  ReadingRevision,
  Verdict,
} from './types'
import { VERDICTS } from './types'

function ok(message?: string, id?: string): ActionOutcome {
  return { ok: true, message, id }
}
function fail(error: string): ActionOutcome {
  return { ok: false, error }
}

function createDeskWorkspace() {
  let current: DeskState = readDeskState() ?? createSeedState()
  const observers = new Set<() => void>()

  function commit(next: DeskState): ActionOutcome {
    const error = writeDeskState(next)
    if (error) return fail(error)
    current = next
    for (const refresh of observers) refresh()
    return ok()
  }

  function prependEvents(state: DeskState, incoming: DeskEvent[]): DeskEvent[] {
    return [...incoming, ...state.events]
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => {
        observers.delete(refresh)
      }
    },

    setActor(actorId: string): ActionOutcome {
      const persona = personaById(actorId)
      if (persona.id !== actorId) return fail('未知演示身份。')
      return commit({ ...current, actorId })
    },

    resetDemo(): ActionOutcome {
      clearDeskState()
      const seed = createSeedState()
      current = seed
      writeDeskState(seed)
      for (const refresh of observers) refresh()
      return ok('演示数据已重置为首装剧本。')
    },

    saveCaptionDraft(draft: CaptionDraft): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'issue')) return fail('当前身份仅可查看图注，不能编辑草稿。')
      if (!draft.title.trim() || !draft.intro.trim() || !draft.outro.trim()) {
        return fail('请补全图注标题、引言与结尾说明。')
      }
      for (const id of draft.rubbingIds) {
        if (!draft.clauses[id]?.trim()) return fail('两张拓片的图注分句都不能为空。')
      }
      const next: DeskState = {
        ...current,
        caption: { ...draft, clauses: { ...draft.clauses }, updatedAt: new Date().toISOString() },
      }
      const outcome = commit(next)
      return outcome.ok ? ok('图注草稿已保存。') : outcome
    },

    issueCaption(note: string): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'issue')) return fail('请切换到编辑或复核员后签发图注。')
      const text = composeCaption(current.caption, current.rubbings)
      const pending = current.rubbings.some(item => item.settlement === 'pending')
      const seq = current.issues.length + 1
      const now = new Date().toISOString()
      const issue = {
        id: uid('issue'),
        seq,
        captionId: current.caption.id,
        version: current.caption.version,
        issuedAt: now,
        issuedBy: `${actor.name}（${actor.role === 'editor' ? '编辑' : '复核员'}）`,
        note: note.trim() || (pending ? '截稿暂用签发：乙判读待重测，图注保留待核标记。' : '截稿签发共用图注。'),
        text,
        provisional: pending,
        readings: current.rubbings.map(item => ({
          rubbingId: item.id,
          code: item.code,
          page: item.page,
          verdict: item.currentVerdict,
          settlement: item.settlement,
        })),
        slots: current.slots
          .filter(slot => slot.rubbingId !== null)
          .map(slot => ({ page: slot.page, plateName: slot.plateName, reservation: slot.reservation })),
        changeStatus: current.change.status,
        manuscriptId: activeManuscript(current),
      }
      const event: DeskEvent = {
        id: uid('evt'),
        at: now,
        kind: 'issue',
        text: `图注 v${seq} 已由${issue.issuedBy}签发，全文快照原样归档${pending ? '（含待重测标记，截稿暂用）' : ''}；此后草稿修改不影响本存档。`,
      }
      const outcome = commit({ ...current, issues: [issue, ...current.issues], events: prependEvents(current, [event]) })
      return outcome.ok ? ok(`图注 v${seq} 已签发并原样归档，可在档案中按原样查阅。`, issue.id) : outcome
    },

    submitRevision(input: { rubbingId: string; verdict: Verdict; note: string }): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'revise')) return fail('访客身份仅可查看判读记录。')
      const rubbing = current.rubbings.find(item => item.id === input.rubbingId)
      if (!rubbing) return fail('请选择要修订的拓片。')
      if (!VERDICTS.includes(input.verdict)) return fail('判读只能是「上翘」或「平腰」。')
      const note = input.note.trim() || '提交时未附补充依据，判读以修订记录为准。'
      const now = new Date().toISOString()
      const revision: ReadingRevision = {
        id: uid('rev'),
        rubbingId: rubbing.id,
        authorId: actor.id,
        authorName: actor.name,
        role: actor.role,
        verdict: input.verdict,
        note,
        at: now,
        kind: 'submission',
        adopted: false,
      }
      const event: DeskEvent = {
        id: uid('evt'),
        at: now,
        kind: 'revise',
        text: `${actor.name}（${actor.role === 'editor' ? '编辑' : '复核员'}）提交拓片${rubbing.code}判读修订：「${input.verdict}」；记录只增保留，待编辑采纳。`,
      }
      const outcome = commit({
        ...current,
        revisions: [revision, ...current.revisions],
        events: prependEvents(current, [event]),
      })
      return outcome.ok ? ok(`拓片${rubbing.code}判读「${input.verdict}」的修订已只增留存。`) : outcome
    },

    /** 两人同时提交不同修订：同一批提交两条互不一致的判读，全部保留 */
    submitConcurrentBatch(rubbingId = 'yi'): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'revise')) return fail('请切换到编辑或复核员后演示并发修订。')
      const rubbing = current.rubbings.find(item => item.id === rubbingId)
      if (!rubbing) return fail('请选择要修订的拓片。')
      const at = new Date().toISOString()
      const batchId = uid('batch')
      const revisions: ReadingRevision[] = [
        {
          id: uid('rev'),
          rubbingId: rubbing.id,
          authorId: 'lin',
          authorName: '林晚',
          role: 'editor',
          verdict: '平腰',
          note: '同一时刻复核归一坐标：腰段两点趋近同一水平带，建议改判「平腰」，请以重测终值为准。',
          at,
          kind: 'concurrent',
          batchId,
          adopted: false,
        },
        {
          id: uid('rev'),
          rubbingId: rubbing.id,
          authorId: 'zhou',
          authorName: '周衡',
          role: 'reviewer',
          verdict: '上翘',
          note: '同一时刻透明板比对：腰缘仍有上翘弧势、与上翘模板距离更近，重测回来前维持旧判「上翘」。',
          at,
          kind: 'concurrent',
          batchId,
          adopted: false,
        },
      ]
      const event: DeskEvent = {
        id: uid('evt'),
        at,
        kind: 'revise',
        text: `两人同时提交拓片${rubbing.code}的不同修订：林晚判「平腰」、周衡判「上翘」；两条判读以并发组 ${batchId.slice(-6)} 同时存档、双方判读均保留、互不覆盖。`,
      }
      const outcome = commit({
        ...current,
        revisions: [...revisions, ...current.revisions],
        events: prependEvents(current, [event]),
      })
      return outcome.ok ? ok('两人同时提交的不同判读已成组保留，互不覆盖。', batchId) : outcome
    },

    adoptRevision(revisionId: string): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'revise')) return fail('当前身份不能采纳判读。')
      const revision = current.revisions.find(item => item.id === revisionId)
      if (!revision) return fail('这条修订记录不存在。')
      const rubbing = current.rubbings.find(item => item.id === revision.rubbingId)
      if (!rubbing) return fail('对应拓片不存在。')
      if (revision.adopted && rubbing.currentVerdict === revision.verdict) {
        return ok('该判读已是当前采纳结论。')
      }
      const now = new Date().toISOString()
      const revisions = current.revisions.map(item =>
        item.rubbingId === revision.rubbingId ? { ...item, adopted: item.id === revisionId } : item,
      )
      const rubbings = current.rubbings.map(item =>
        item.id === rubbing.id
          ? {
              ...item,
              currentVerdict: revision.verdict,
              settlement: 'settled' as const,
              decidedAt: now,
              waitingRetestId: undefined,
              basis: `采纳 ${revision.authorName} 于 ${new Date(revision.at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} 提交的判读「${revision.verdict}」。依据：${revision.note}`,
            }
          : item,
      )
      const event: DeskEvent = {
        id: uid('evt'),
        at: now,
        kind: 'revise',
        text: `${actor.name}采纳拓片${rubbing.code}的判读「${revision.verdict}」为当前定论；同拓其他判读（含并发双方）仍原样保留在修订日志。`,
      }
      const outcome = commit({ ...current, revisions, rubbings, events: prependEvents(current, [event]) })
      return outcome.ok ? ok(`已采纳拓片${rubbing.code}「${revision.verdict}」为当前定论；其他判读仍保留。`) : outcome
    },

    receiveRetest(input: { rubbingId: string; result: Verdict; measurement: string }): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'retest')) return fail('当前身份不能登记重测回传。')
      const rubbing = current.rubbings.find(item => item.id === input.rubbingId)
      if (!rubbing) return fail('请选择重测对应的拓片。')
      const record = current.retests.find(item => item.rubbingId === input.rubbingId && item.arrivedAt === null)
      if (!record) return fail('该拓片没有待回传的重测记录（可能已登记）。')
      if (!VERDICTS.includes(input.result)) return fail('重测结论只能是「上翘」或「平腰」。')
      const now = new Date().toISOString()
      const manuscript = activeManuscript(current)
      const retests = current.retests.map(item =>
        item.id === record.id
          ? {
              ...item,
              arrivedAt: now,
              result: input.result,
              measurement: input.measurement.trim(),
              manuscriptId: manuscript,
            }
          : item,
      )
      const revision: ReadingRevision = {
        id: uid('rev'),
        rubbingId: rubbing.id,
        authorId: 'retest',
        authorName: '重测回传',
        role: 'system',
        verdict: input.result,
        note: `明早重测记录：${input.measurement.trim() || '透明板转正复测，归一坐标与模板距离已存档。'}（到达时稿件上下文：${manuscript === 'original' ? '原稿' : '换版稿'}）`,
        at: now,
        kind: 'retest',
        adopted: false,
      }
      const event: DeskEvent = {
        id: uid('evt'),
        at: now,
        kind: 'retest',
        text: `拓片${rubbing.code}的晚到重测记录到达，结论「${input.result}」；按到达时上下文盖章，本记录仍归${manuscript === 'original' ? '原稿' : '换版稿'}（换版已撤回时不会记入已撤回的换版稿）。`,
      }
      const outcome = commit({
        ...current,
        retests,
        revisions: [revision, ...current.revisions],
        events: prependEvents(current, [event]),
      })
      if (outcome.ok) return ok(`重测记录已登记并归属${manuscript === 'original' ? '原稿' : '换版稿'}`, revision.id)
      return outcome
    },

    renameSlot(page: number, rawName: string): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'plate')) return fail('当前身份不能改动工作台版名。')
      const slot = current.slots.find(item => item.page === page)
      if (!slot) return fail('工作台没有这一页的版位。')
      const name = rawName.trim()
      const old = slot.plateName
      if (name === old) return ok('版名未变化。')
      const now = new Date().toISOString()
      const triggersRelayout = Boolean(slot.tentative && old && name)
      const slots = current.slots.map(item => {
        if (item.page !== page) {
          return triggersRelayout && (RELAYOUT_PAGES as readonly number[]).includes(item.page)
            ? { ...item, needsRelayout: true }
            : item
        }
        const next = { ...item, plateName: name, updatedAt: now }
        if (!name) {
          next.reservation = 'open'
          next.tentative = false
          next.releasedTo = undefined
        } else if (item.tentative) {
          next.reservation = 'tentative'
          next.tentative = true
        } else if (item.reservation === 'open' || item.reservation === 'released') {
          next.reservation = 'reserved'
          next.tentative = false
          next.releasedTo = undefined
        }
        if (triggersRelayout && (RELAYOUT_PAGES as readonly number[]).includes(page)) {
          next.needsRelayout = true
        }
        return next
      })
      const rubbing = slot.rubbingId ? current.rubbings.find(item => item.id === slot.rubbingId) : undefined
      const event: DeskEvent = {
        id: uid('evt'),
        at: now,
        kind: 'plate',
        text: !name
          ? `第${page}页（${rubbing ? `拓片${rubbing.code}` : '别页'}）版名已清空，状态置为「版名空缺」；截稿巡检将把该版位让给别页。`
          : triggersRelayout
            ? `第${page}页暂列版名由「${old}」改为「${name}」；按换版约定，第17、18两页标记「需重排」。`
            : `第${page}页工作台版名更新为「${name}」，排版员照此留位。`,
      }
      const outcome = commit({ ...current, slots, events: prependEvents(current, [event]) })
      if (!outcome.ok) return outcome
      if (!name) return ok(`第${page}页版名已清空，截稿巡检将按空名规则让位。`)
      if (triggersRelayout) return ok('暂列版名已修改，第17、18两页已标记需重排。')
      return ok(`第${page}页版名已保存，排版员将照此留位。`)
    },

    applyTentativeHold(): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'plate')) return fail('请切换到编辑或排版员执行暂列留位。')
      const now = new Date().toISOString()
      const changed: string[] = []
      const slots = current.slots.map(slot => {
        if (slot.rubbingId === null || !(RELAYOUT_PAGES as readonly number[]).includes(slot.page)) return slot
        const rubbing = current.rubbings.find(item => item.id === slot.rubbingId)
        if (!rubbing) return slot
        if (slot.plateName.trim() && slot.reservation === 'reserved' && !slot.tentative) return slot
        const name = tentativeNameFor(rubbing)
        changed.push(`第${slot.page}页（拓片${rubbing.code}）→ ${name}`)
        return {
          ...slot,
          plateName: name,
          reservation: 'tentative' as const,
          tentative: true,
          releasedTo: undefined,
          updatedAt: now,
        }
      })
      if (!changed.length) return ok('两页版名均已是正式留位，无需暂列。')
      const event: DeskEvent = {
        id: uid('evt'),
        at: now,
        kind: 'plate',
        text: `执行「暂列版名留位」保住两页版位：${changed.join('；')}。暂列名明早重测后仍可修改，一旦改名第17、18两页需重排；图注待核标记保留以防错排。`,
      }
      const outcome = commit({ ...current, slots, events: prependEvents(current, [event]) })
      return outcome.ok ? ok('已为待定论页面设置暂列版名，第17、18两页版位均已保住。') : outcome
    },

    runCutoffInspection(): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'plate')) return fail('请切换到编辑或排版员执行截稿巡检。')
      const now = new Date().toISOString()
      const targets = planCutoffInspection(current.slots)
      if (!targets.length) {
        const event: DeskEvent = {
          id: uid('evt'),
          at: now,
          kind: 'plate',
          text: '截稿巡检完成：两张拓片页均有版名，未触发空名让位，第17、18页版位保持。',
        }
        const outcome = commit({ ...current, events: prependEvents(current, [event]) })
        return outcome.ok ? ok('巡检完成：没有空名版位，两页留位正常。') : outcome
      }
      const targetPages = new Set(targets.map(slot => slot.page))
      const events: DeskEvent[] = targets.map(slot => {
        const rubbing = slot.rubbingId ? current.rubbings.find(item => item.id === slot.rubbingId) : undefined
        return {
          id: uid('evt'),
          at: now,
          kind: 'plate' as const,
          text: `截稿巡检：第${slot.page}页（${rubbing ? `拓片${rubbing.code}` : '别页'}）版名为空，按规则版位让给${RELEASE_TARGET}；空着即让给别页。`,
        }
      })
      const slots = current.slots.map(slot => (targetPages.has(slot.page) ? buildReleasedSlot(slot, now) : slot))
      const outcome = commit({ ...current, slots, events: prependEvents(current, events) })
      if (outcome.ok) {
        return ok(`巡检完成：${targets.map(slot => `第${slot.page}页`).join('、')}空名版位已让给别页。`)
      }
      return outcome
    },

    withdrawChange(reason: string): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'withdraw')) return fail('只有编辑可以撤回换版。')
      if (current.change.status === 'withdrawn') return fail('换版已经撤回，当前就是原稿上下文。')
      const now = new Date().toISOString()
      const slots = current.slots.map(slot =>
        slot.rubbingId !== null
          ? {
              ...slot,
              plateName: slot.originalName,
              reservation: 'reserved' as const,
              tentative: false,
              needsRelayout: false,
              releasedTo: undefined,
              updatedAt: now,
            }
          : slot,
      )
      const change = {
        ...current.change,
        status: 'withdrawn' as const,
        withdrawnAt: now,
        withdrawReason: reason.trim(),
      }
      const event: DeskEvent = {
        id: uid('evt'),
        at: now,
        kind: 'change',
        text: `换版单 ${change.id} 已撤回${reason.trim() ? `（原因：${reason.trim()}）` : ''}：第17、18页版名恢复原稿；晚到的重测记录此后仍归原稿，换版期间的修订与签发存档不删除。`,
      }
      const outcome = commit({ ...current, slots, change, events: prependEvents(current, [event]) })
      return outcome.ok ? ok('换版已撤回：第17、18页恢复原稿版名，此后晚到重测归原稿。') : outcome
    },

    clearRelayout(): ActionOutcome {
      const actor = personaById(current.actorId)
      if (!roleCan(actor.role, 'plate')) return fail('当前身份不能清除重排标记。')
      if (!current.slots.some(slot => slot.needsRelayout)) return ok('当前没有待处理的重排标记。')
      const now = new Date().toISOString()
      const slots = current.slots.map(slot => ({ ...slot, needsRelayout: false, updatedAt: now }))
      const event: DeskEvent = {
        id: uid('evt'),
        at: now,
        kind: 'plate',
        text: '第17、18两页重排完成，已清除「需重排」标记；版名与图注按新判读一致。',
      }
      const outcome = commit({ ...current, slots, events: prependEvents(current, [event]) })
      return outcome.ok ? ok('两页重排标记已清除。') : outcome
    },
  }
}

export type DeskWorkspace = ReturnType<typeof createDeskWorkspace>

export const desk = createDeskWorkspace()

if (typeof window !== 'undefined') {
  ;(window as unknown as { __plateDesk?: DeskWorkspace }).__plateDesk = desk
}
