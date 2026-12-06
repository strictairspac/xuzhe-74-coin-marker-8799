/** 图录换版校核台的领域模型。所有修订、签发与事件均为只增记录。 */

export type Verdict = '上翘' | '平腰'
export const VERDICTS: Verdict[] = ['上翘', '平腰']

/** 拓片定论状态：settled=已有定论；pending=旧判在案、重测待回 */
export type Settlement = 'settled' | 'pending'

export type RoleId = 'editor' | 'reviewer' | 'typesetter' | 'visitor'

export type ManuscriptId = 'original' | 'change'

export type ChangeStatus = 'active' | 'withdrawn'

/** 版位留位状态：reserved=正式版名留位；tentative=暂列版名保位；open=版名空缺待巡检；released=空名已让位 */
export type SlotReservation = 'reserved' | 'tentative' | 'open' | 'released'

export type RevisionKind = 'initial' | 'regrade' | 'submission' | 'concurrent' | 'retest'

export interface Persona {
  id: string
  name: string
  role: RoleId
  label: string
}

export interface Rubbing {
  id: string
  /** 甲 / 乙 */
  code: string
  label: string
  title: string
  /** 落版页码 */
  page: number
  /** 当前采纳的判读（修订历史中另有全部判读） */
  currentVerdict: Verdict
  settlement: Settlement
  decidedAt?: string
  basis: string
  waitingRetestId?: string
}

export interface ReadingRevision {
  id: string
  rubbingId: string
  authorId: string
  authorName: string
  role: RoleId | 'system'
  verdict: Verdict
  note: string
  at: string
  kind: RevisionKind
  /** 同一批并发提交共享 batchId，便于成组保留与展示 */
  batchId?: string
  /** 该判读是否为当前采纳结论 */
  adopted: boolean
}

export interface RetestRecord {
  id: string
  rubbingId: string
  orderedAt: string
  orderedBy: string
  expectedAt: string
  arrivedAt: string | null
  result?: Verdict
  measurement?: string
  /** 到达时按当前稿件上下文盖章：撤回换版后到达即归原稿 */
  manuscriptId: ManuscriptId | null
}

export interface CaptionDraft {
  id: string
  code: string
  title: string
  rubbingIds: [string, string]
  intro: string
  /** 每张拓片对应的图注分句（工作草稿，可编辑） */
  clauses: Record<string, string>
  outro: string
  version: number
  updatedAt: string
}

/** 签发瞬间的不可变快照；档案只存这份全文，不随草稿变化 */
export interface CaptionIssue {
  id: string
  seq: number
  captionId: string
  version: number
  issuedAt: string
  issuedBy: string
  note: string
  /** 签发时按原样成文的完整图注 */
  text: string
  provisional: boolean
  readings: { rubbingId: string; code: string; page: number; verdict: Verdict; settlement: Settlement }[]
  slots: { page: number; plateName: string; reservation: SlotReservation }[]
  changeStatus: ChangeStatus
  manuscriptId: ManuscriptId
}

export interface PlateSlot {
  page: number
  /** 关联拓片；别页补白版位可为 null */
  rubbingId: string | null
  /** 工作台上的版名，排版员据此留位；空串表示未列名 */
  plateName: string
  /** 换版前原稿版名，撤回换版时恢复 */
  originalName: string
  reservation: SlotReservation
  /** 是否为暂列版名（明早可改，改名触发两页重排） */
  tentative: boolean
  /** 改名后两页是否需要重排 */
  needsRelayout: boolean
  /** 本次换版牵动的两页 */
  relayoutPages: number[]
  /** 空名让位去向 */
  releasedTo?: string
  updatedAt: string
}

export interface DeskEvent {
  id: string
  at: string
  kind: 'info' | 'revise' | 'plate' | 'issue' | 'change' | 'retest'
  text: string
}

export interface PlateChange {
  id: string
  status: ChangeStatus
  openedAt: string
  withdrawnAt: string | null
  withdrawReason: string
}

export interface DeskState {
  schema: 1
  actorId: string
  deadlineAt: string
  rubbings: Rubbing[]
  revisions: ReadingRevision[]
  retests: RetestRecord[]
  caption: CaptionDraft
  issues: CaptionIssue[]
  slots: PlateSlot[]
  change: PlateChange
  events: DeskEvent[]
}

export interface ActionOutcome {
  ok: boolean
  error?: string
  message?: string
  id?: string
}
