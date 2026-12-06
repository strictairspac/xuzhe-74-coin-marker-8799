import type { Item, Parameters, Result } from '../core/types'
import { errorDistance, normalize, templates } from './templates'

export function evaluate(items: Item[], parameters: Parameters): Result {
  const limit = Number(parameters.maximum)
  const margin = Number(parameters.margin)
  const samples = items.map(item => {
    const radius = Number(item.values.radius)
    const direction = Number(item.values.reference)
    const a = normalize({ x: Number(item.values.ax), y: Number(item.values.ay) }, radius, direction)
    const b = normalize({ x: Number(item.values.bx), y: Number(item.values.by) }, radius, direction)
    const candidates = templates.map(reference => ({
      reference,
      error: 100 * errorDistance(a, b, reference.markA, reference.markB),
    })).sort((first, second) => first.error - second.error)
    const best = candidates[0]
    const second = candidates[1]
    const gap = second.error - best.error
    const outside = Math.hypot(a.x, a.y) > 1 || Math.hypot(b.x, b.y) > 1
    const issues = [
      outside && '测点越过币缘',
      best.error > limit && '点距超限',
      gap < margin && '候选接近',
    ].filter(Boolean).join('、')
    return { item, best, second, gap, issues }
  })
  const manual = samples.filter(sample => sample.issues).length
  const percent = (n: number) => n.toFixed(1) + '%'
  return {
    headline: !samples.length ? '等待币面量点' : manual ? `${manual} 张需人工校稿` : '初编样图均能归入参考版式',
    summary: '横条为两处纹样匹配的均方根点距，按币缘半径计。参考线标记允许的最大点距。版式坐标来自合成教学图样。',
    metrics: [
      { label: '可初编', value: `${samples.length - manual} / ${samples.length}`, detail: '点距与分差同时通过' },
      { label: '最近候选的最大点距', value: percent(Math.max(0, ...samples.map(sample => sample.best.error))), detail: `上限 ${percent(limit)}` },
      { label: '候选最小分差', value: samples.length ? percent(Math.min(...samples.map(sample => sample.gap))) : '待测', detail: `下限 ${percent(margin)}` },
    ],
    findings: samples.map(({ item, best, second, gap, issues }) => ({
      id: item.id, title: item.name,
      detail: `${best.reference.name} ${percent(best.error)} · 次选${second.reference.name} · 分差 ${percent(gap)}`,
      value: issues || '可初编', tone: issues ? 'warn' : 'good',
    })),
    plot: {
      title: '归一后的候选点距', unit: '半径%', variant: 'bars',
      marks: samples.map(({ item, best }) => ({ label: item.name, value: best.error, limit, group: best.reference.name })),
    },
  }
}
