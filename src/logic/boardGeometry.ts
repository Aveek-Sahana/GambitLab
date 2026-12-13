import type { Side } from '../data/types'

export const SQ = 100 // viewBox units per square

/** Square name -> center point in viewBox units for the given orientation. */
export function squareCenter(square: string, orientation: Side): [number, number] {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  const col = orientation === 'white' ? file : 7 - file
  const row = orientation === 'white' ? 7 - rank : rank
  return [(col + 0.5) * SQ, (row + 0.5) * SQ]
}

/** Square name under a viewBox point. */
function squareAt(x: number, y: number, orientation: Side): string {
  const col = Math.min(7, Math.max(0, Math.floor(x / SQ)))
  const row = Math.min(7, Math.max(0, Math.floor(y / SQ)))
  const file = orientation === 'white' ? col : 7 - col
  const rank = orientation === 'white' ? 7 - row : row
  return String.fromCharCode(97 + file) + (rank + 1)
}

/** Axis-aligned box in viewBox units. */
export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

const boxAround = (x: number, y: number, w: number, h: number): Box => ({
  x0: x - w / 2,
  y0: y - h / 2,
  x1: x + w / 2,
  y1: y + h / 2,
})

/** Share of `a`'s area covered by `b` (0..1). */
function overlapShare(a: Box, b: Box): number {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
  return w > 0 && h > 0 ? (w * h) / ((a.x1 - a.x0) * (a.y1 - a.y0)) : 0
}

/** Gap kept between neighbouring labels, in viewBox units. */
const LABEL_GAP = 6

/**
 * Places an arrow label. In order of importance it:
 *  1. never covers the square of the piece that would make the move,
 *  2. stays clear of labels already placed (`avoid`),
 *  3. avoids covering other pieces,
 *  4. stays near the middle of its own arrow.
 * `w`/`h` is the tap area and `vw`/`vh` the visible pill, in viewBox units
 * (100 per square). Candidates run along the shaft, past the head, and to
 * either side of it.
 */
export function labelPoint(
  from: string,
  to: string,
  orientation: Side,
  occupied: Set<string>,
  w = 60,
  h = 34,
  avoid: Box[] = [],
  vw = w,
  vh = h,
): [number, number] {
  const [sx, sy] = squareCenter(from, orientation)
  const [ex, ey] = squareCenter(to, orientation)
  const len = Math.hypot(ex - sx, ey - sy)
  const nx = -(ey - sy) / len
  const ny = (ex - sx) / len
  const ideal = 0.58

  let best: [number, number] = [sx + (ex - sx) * ideal, sy + (ey - sy) * ideal]
  let bestScore = Infinity
  for (const t of [0.58, 0.5, 0.66, 0.42, 0.74, 0.82, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2]) {
    for (const off of [0, 38, -38, 70, -70, 110, -110]) {
      const x = sx + (ex - sx) * t + nx * off
      const y = sy + (ey - sy) * t + ny * off
      const x0 = x - w / 2
      const x1 = x + w / 2
      const y0 = y - h / 2
      const y1 = y + h / 2
      let score = Math.abs(t - ideal) * 2 + Math.abs(off) / 40
      if (x0 < 0 || y0 < 0 || x1 > 8 * SQ || y1 > 8 * SQ) score += 50
      const hit = new Set<string>()
      for (const px of [x0 + 1, (x0 + x) / 2, x, (x + x1) / 2, x1 - 1])
        for (const py of [y0 + 1, y, y1 - 1]) {
          if (px < 0 || py < 0 || px >= 8 * SQ || py >= 8 * SQ) continue
          hit.add(squareAt(px, py, orientation))
        }
      for (const sq of hit) if (occupied.has(sq)) score += sq === from ? 1000 : 10
      if (avoid.length) {
        const mine = boxAround(x, y, vw + LABEL_GAP, vh + LABEL_GAP)
        for (const other of avoid) score += 400 * overlapShare(mine, other)
      }
      if (score < bestScore) {
        bestScore = score
        best = [x, y]
      }
    }
  }
  return best
}

export interface LabelRequest {
  from: string
  to: string
  /** Tap area, viewBox units. */
  w: number
  h: number
  /** Visible pill, viewBox units. */
  vw: number
  vh: number
}

/** Places labels one after another, each steering clear of those before it. */
export function placeLabels(requests: LabelRequest[], orientation: Side, occupied: Set<string>): [number, number][] {
  const placed: Box[] = []
  return requests.map((r) => {
    const p = labelPoint(r.from, r.to, orientation, occupied, r.w, r.h, placed, r.vw, r.vh)
    placed.push(boxAround(p[0], p[1], r.vw, r.vh))
    return p
  })
}
