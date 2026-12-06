export type Position = { x: number; y: number }

export const templates = [
  { name: '上翘版', markA: { x: .38, y: -.44 }, markB: { x: -.45, y: .22 } },
  { name: '平腰版', markA: { x: .5, y: -.25 }, markB: { x: -.55, y: .12 } },
  { name: '深腹版', markA: { x: .31, y: -.35 }, markB: { x: -.51, y: .47 } },
]

export function normalize(point: Position, radius: number, reference: number): Position {
  const radians = reference * Math.PI / 180
  const c = Math.cos(radians)
  const s = Math.sin(radians)
  return { x: (point.x * c + point.y * s) / radius, y: (-point.x * s + point.y * c) / radius }
}

export function errorDistance(a: Position, b: Position, referenceA: Position, referenceB: Position) {
  return Math.hypot(a.x - referenceA.x, a.y - referenceA.y, b.x - referenceB.x, b.y - referenceB.y) / Math.SQRT2
}
