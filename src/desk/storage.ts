import type { DeskState } from './types'

const KEY = 'quota-plate-desk:change:v1'

export function readDeskState(): DeskState | undefined {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return undefined
    const data = JSON.parse(raw) as DeskState
    if (
      data?.schema !== 1 ||
      !Array.isArray(data.rubbings) ||
      !Array.isArray(data.revisions) ||
      !Array.isArray(data.retests) ||
      !Array.isArray(data.issues) ||
      !Array.isArray(data.slots) ||
      !Array.isArray(data.events) ||
      !data.caption ||
      !data.change
    ) {
      return undefined
    }
    return data
  } catch {
    return undefined
  }
}

export function writeDeskState(state: DeskState): string {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或导出图注签发凭证。'
  }
}

export function clearDeskState() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 忽略存储不可用 */
  }
}
