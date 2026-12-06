import brief from '../../brief.json'
import type { RoleId } from './types'

export const deskMeta = brief

export const deskRoutes = ['/', '/readings', '/plates', '/captions'] as const
export const deskModules = ['截稿总览', '判读修订', '版名版位', '图注档案'] as const

export const DEADLINE_AT = '2026-12-06T22:00:00+08:00'
export const RETEST_EXPECTED_AT = '2026-12-07T08:30:00+08:00'
/** 换版牵动的两页 */
export const RELAYOUT_PAGES = [17, 18] as const
/** 空名版位巡检后的让位去向 */
export const RELEASE_TARGET = '第21页 · 资料补页'

export const personas = [
  { id: 'lin', name: '林晚', role: 'editor' as RoleId, label: '编辑 · 林晚' },
  { id: 'zhou', name: '周衡', role: 'reviewer' as RoleId, label: '复核员 · 周衡' },
  { id: 'chen', name: '陈墨', role: 'typesetter' as RoleId, label: '排版员 · 陈墨' },
  { id: 'guest', name: '访客', role: 'visitor' as RoleId, label: '访客（只读）' },
]

export type ActionKey = 'revise' | 'retest' | 'issue' | 'plate' | 'withdraw'

export function roleCan(role: RoleId, action: ActionKey): boolean {
  if (role === 'visitor') return false
  switch (action) {
    case 'revise':
    case 'retest':
      return role === 'editor' || role === 'reviewer'
    case 'issue':
      return role === 'editor' || role === 'reviewer'
    case 'plate':
      return role === 'editor' || role === 'typesetter'
    case 'withdraw':
      return role === 'editor'
  }
}

export function personaById(id: string) {
  return personas.find(item => item.id === id) ?? personas[0]
}

const beijingFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const beijingFullFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

/** 统一按北京时间渲染，避免运行容器时区影响演练口径 */
export function formatTime(value: string | null | undefined, withSeconds = false): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return (withSeconds ? beijingFullFormatter : beijingFormatter).format(date).replace(/\//g, '-')
}

export function formatClock(date: Date): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

export function uid(prefix: string): string {
  const rand = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${rand}`
}
