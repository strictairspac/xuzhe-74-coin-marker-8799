import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'maximum', label: '允许最大点距', type: 'number', unit: '半径%', min: 1, max: 80, step: .1 },
  { key: 'margin', label: '最小候选分差', type: 'number', unit: '半径%', min: 0, max: 60, step: .1 },
]

export const scenarios: Scenario[] = [
  { name: '初编通用容差', description: '用于先行整理可区分的照片。', values: { maximum: 15, margin: 2 } },
  { name: '制版严审', description: '图录最终交付前收紧定位与候选分差。', values: { maximum: 5, margin: 10 } },
  { name: '重测前初筛', description: '宽容差搜集候选，留下币缘外测点。', values: { maximum: 25, margin: 0 } },
]
