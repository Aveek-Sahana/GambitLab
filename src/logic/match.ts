import type { Ply, Side, Theory, Variation } from '../data/types'

/** A move the user has played on the exploration board. */
export interface PlayedMove {
  san: string
  uci: string
}

export interface TheoryMatch {
  theory: Theory
  /** Variations whose move order starts with the played history. */
  variations: Variation[]
  /** True when some recorded variation ends exactly at the current position. */
  complete: boolean
  /** Distinct next plies across the matching variations (empty if every match is complete). */
  next: Ply[]
}

export const sideToColor = (side: Side): 'w' | 'b' => (side === 'white' ? 'w' : 'b')

export function variationMatches(v: Variation, history: readonly PlayedMove[]): boolean {
  if (history.length > v.plies.length) return false
  for (let i = 0; i < history.length; i++) if (v.plies[i].uci !== history[i].uci) return false
  return true
}

/** Theories for `side` that are still reachable after `history`, in repertoire order. */
export function matchTheories(theories: readonly Theory[], side: Side, history: readonly PlayedMove[]): TheoryMatch[] {
  const out: TheoryMatch[] = []
  for (const theory of theories) {
    if (theory.side !== side) continue
    const variations = theory.variations.filter((v) => variationMatches(v, history))
    if (!variations.length) continue
    const next = new Map<string, Ply>()
    for (const v of variations) {
      const p = v.plies[history.length]
      if (p && !next.has(p.uci)) next.set(p.uci, p)
    }
    out.push({
      theory,
      variations,
      complete: variations.some((v) => v.plies.length === history.length),
      next: [...next.values()],
    })
  }
  return out
}

export interface ArrowGroup {
  uci: string
  from: string
  to: string
  san: string
  /** Distinct theories behind this arrow, in repertoire order. */
  theoryIds: string[]
  /** Short name when one theory uses it, otherwise the theory count. */
  label: string
  /** Index into the arrow palette, stable for this position. */
  colorIndex: number
}

/** One arrow per distinct next move; two variations of one theory count once. */
export function groupArrows(matches: readonly TheoryMatch[]): ArrowGroup[] {
  const groups = new Map<string, { ply: Ply; ids: string[]; shorts: string[] }>()
  for (const m of matches) {
    for (const p of m.next) {
      let g = groups.get(p.uci)
      if (!g) groups.set(p.uci, (g = { ply: p, ids: [], shorts: [] }))
      if (!g.ids.includes(m.theory.id)) {
        g.ids.push(m.theory.id)
        g.shorts.push(m.theory.short)
      }
    }
  }
  return [...groups.values()].map((g, i) => ({
    uci: g.ply.uci,
    from: g.ply.uci.slice(0, 2),
    to: g.ply.uci.slice(2, 4),
    san: g.ply.san,
    theoryIds: g.ids,
    label: g.ids.length === 1 ? g.shorts[0] : String(g.ids.length),
    colorIndex: i,
  }))
}

/**
 * For the guide: distinct continuations at `ply` among variations that agree
 * with `line` up to that point. More than one entry means the line forks there.
 */
export function forkOptions(theory: Theory, line: readonly PlayedMove[], ply: number): { ply: Ply; variationIndex: number }[] {
  const seen = new Map<string, { ply: Ply; variationIndex: number }>()
  theory.variations.forEach((v, idx) => {
    if (!variationMatches(v, line.slice(0, ply))) return
    const p = v.plies[ply]
    if (p && !seen.has(p.uci)) seen.set(p.uci, { ply: p, variationIndex: idx })
  })
  return [...seen.values()]
}
