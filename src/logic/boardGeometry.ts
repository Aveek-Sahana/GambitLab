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

/**
 * Places an arrow label so its tap area covers no piece if possible, and never
 * the square of the piece that would make the move.
 * `w` and `h` are the label's tap area in viewBox units (100 per square).
 * Candidates run along the shaft, a little past the head, and to either side.
 */
export function labelPoint(
  from: string,
  to: string,
  orientation: Side,
  occupied: Set<string>,
  w = 60,
  h = 34,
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
      if (score < bestScore) {
        bestScore = score
        best = [x, y]
      }
    }
  }
  return best
}
