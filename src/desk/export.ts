import type { CaptionIssue, DeskState } from './types'

function download(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 导出单条签发图注的不可变凭证（含成文全文与当时快照） */
export function exportIssue(issue: CaptionIssue) {
  download(
    `plate-caption-v${issue.seq}-${issue.id.slice(-6)}.json`,
    JSON.stringify({ kind: 'caption-issue-v1', exportedAt: new Date().toISOString(), issue }, null, 2),
  )
}

/** 导出整个工作台：修订只增日志、重测归属、版位与全部签发档案 */
export function exportArchive(state: DeskState) {
  download(
    `plate-desk-archive-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({ kind: 'plate-desk-archive-v1', exportedAt: new Date().toISOString(), state }, null, 2),
  )
}
