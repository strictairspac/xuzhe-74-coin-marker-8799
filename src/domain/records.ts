import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'radius', label: '币缘半径', type: 'number', unit: 'px', min: 10, max: 3000 },
  { key: 'reference', label: '朝向角（顺时针）', type: 'number', unit: '°', min: -180, max: 180, step: .1 },
  { key: 'ax', label: 'A 点横偏移', type: 'number', unit: 'px', min: -3000, max: 3000 },
  { key: 'ay', label: 'A 点纵偏移', type: 'number', unit: 'px', min: -3000, max: 3000 },
  { key: 'bx', label: 'B 点横偏移', type: 'number', unit: 'px', min: -3000, max: 3000 },
  { key: 'by', label: 'B 点纵偏移', type: 'number', unit: 'px', min: -3000, max: 3000 },
]

export const seedRecords: Item[] = [
  { id: 'H01', name: 'H01-正拍', group: '一号图录', values: { radius: 200, reference: 0, ax: 78, ay: -86, bx: -86, by: 45 }, note: '同一币缘基准，A 点是上弧，B 点是左纹。' },
  { id: 'H02', name: 'H02-窄边', group: '一号图录', values: { radius: 180, reference: 0, ax: 88, ay: -47, bx: -96, by: 20 }, note: '原始像素半径较小。' },
  { id: 'H03', name: 'H03-转拍', group: '一号图录', values: { radius: 220, reference: 90, ax: 74, ay: 70, bx: -105, by: -114 }, note: '朝向引导点朝下。' },
  { id: 'H04', name: 'H04-异相', group: '二号图录', values: { radius: 210, reference: 0, ax: 86, ay: -83, bx: -98, by: 42 }, note: 'A 点贴近上翘版边缘。' },
  { id: 'H05', name: 'H05-低对比', group: '二号图录', values: { radius: 196, reference: 0, ax: 84, ay: -72, bx: -94, by: 35 }, note: '两处有轻微阴影，待校稿。' },
  { id: 'H06', name: 'H06-换向补测', group: '二号图录', values: { radius: 208, reference: -90, ax: -54, ay: -102, bx: 25, by: 114 }, note: '核对负向旋转和左纹位置。' },
]
