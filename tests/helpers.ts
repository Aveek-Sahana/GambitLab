import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compileRepertoire } from '../src/data/compile'
import type { Theory } from '../src/data/types'
import type { PlayedMove } from '../src/logic/match'
import { Chess } from 'chess.js'

export function loadDir(...dirs: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const d of dirs) for (const f of readdirSync(d)) if (f.endsWith('.yaml')) out[join(d, f)] = readFileSync(join(d, f), 'utf8')
  return out
}

export function loadRepertoire(): Theory[] {
  return compileRepertoire(loadDir('repertoire/white', 'repertoire/black')).theories
}

/** "e4 e5 Nf3" -> PlayedMove[] */
export function play(sans: string): PlayedMove[] {
  const g = new Chess()
  return sans
    .split(/\s+/)
    .filter(Boolean)
    .map((s) => {
      const m = g.move(s)
      return { san: m.san, uci: m.from + m.to + (m.promotion ?? '') }
    })
}
