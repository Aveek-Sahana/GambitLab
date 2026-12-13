export type Side = 'white' | 'black'
export type Kind = 'gambit' | 'trap' | 'opening'

/** One half-move inside a compiled variation. */
export interface Ply {
  /** Canonical SAN from chess.js (no annotation), used for display and matching fallbacks. */
  san: string
  /** from+to(+promotion) e.g. "e2e4", "g7g8q". Used for matching and arrows. */
  uci: string
  /** SAN plus the author's annotation, e.g. "O-O!". Display only. */
  display: string
  color: 'w' | 'b'
}

export interface Variation {
  /** Branch labels from root to leaf, e.g. ["If Black captures with the rook"]. */
  labels: string[]
  plies: Ply[]
}

export interface Theory {
  id: string
  name: string
  short: string
  side: Side
  kind: Kind
  description?: string
  variations: Variation[]
}

/** Shape of a theory file on disk. */
export interface BranchSource {
  label?: string
  moves: string
  branches?: BranchSource[]
}

export interface TheorySource extends BranchSource {
  name: string
  short?: string
  side: Side
  kind?: Kind
  description?: string
}

export interface Issue {
  level: 'error' | 'warning'
  theory: string
  variation: string
  /** Move as written, prefixed with its number, e.g. "13. Rf4+". */
  move?: string
  /** 1-based half-move index from the starting position. */
  ply?: number
  message: string
}

export function formatIssue(i: Issue): string {
  const where = [i.theory, i.variation].filter(Boolean).join(' › ')
  const move = i.move ? ` › ${i.move}${i.ply ? ` (ply ${i.ply})` : ''}` : ''
  return `${i.level.toUpperCase()}: ${where}${move}: ${i.message}`
}
