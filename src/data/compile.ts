import { Chess, type Move } from 'chess.js'
import { parse as parseYaml } from 'yaml'
import type { BranchSource, Issue, Kind, Ply, Side, Theory, TheorySource, Variation } from './types'

/**
 * Turns a human-written theory file into a compiled Theory.
 * Every path from the root to a leaf becomes one Variation, and every
 * variation is replayed from the starting position with chess.js, so a
 * compiled theory is always legal chess.
 */

interface Token {
  text: string
  /** Ply index (0-based) this token's move number says it should be, if numbered. */
  numberedPly?: number
}

const RESULT_TOKENS = new Set(['1-0', '0-1', '1/2-1/2', '½-½', '*'])

export function tokenize(moves: string): Token[] {
  const tokens: Token[] = []
  let pendingPly: number | undefined
  const re = /(\d+)\s*(\.\.\.|…|\.)|(\S+)/g
  for (const m of moves.matchAll(re)) {
    if (m[1]) {
      const n = Number(m[1])
      pendingPly = (n - 1) * 2 + (m[2] === '.' ? 0 : 1)
      continue
    }
    const text = m[3]
    if (RESULT_TOKENS.has(text)) continue
    tokens.push({ text, numberedPly: pendingPly })
    pendingPly = undefined
  }
  return tokens
}

/** "13. Rf4+" / "11... gxh6" for error messages. */
export function moveLabel(plyIndex: number, text: string): string {
  const n = Math.floor(plyIndex / 2) + 1
  return plyIndex % 2 === 0 ? `${n}. ${text}` : `${n}... ${text}`
}

const SAN_RE = /^([NBRQK])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=?([NBRQ]))?$/

type Resolved =
  | { ok: true; move: Move; annotation: string; suffix: string; written: string }
  | { ok: false; message: string }

/** Finds the one legal move a written SAN token means, or explains why there is none. */
export function resolveSan(game: Chess, token: string): Resolved {
  const annotation = token.match(/[!?]+$/)?.[0] ?? ''
  let clean = token.slice(0, token.length - annotation.length)
  const suffix = clean.match(/[+#]+$/)?.[0] ?? ''
  clean = clean.slice(0, clean.length - suffix.length)
  if (/^[0O]-[0O](-[0O])?$/.test(clean)) clean = clean.replace(/0/g, 'O')

  const legal = game.moves({ verbose: true })
  const bare = (san: string) => san.replace(/[+#]$/, '')

  const exact = legal.filter((mv) => bare(mv.san) === clean)
  if (exact.length === 1) return { ok: true, move: exact[0], annotation, suffix, written: clean }

  const m = clean.match(SAN_RE)
  if (!m) return { ok: false, message: `cannot read "${token}" as a chess move` }
  const [, pieceLetter, file, rank, , to, promo] = m
  const piece = pieceLetter ? pieceLetter.toLowerCase() : 'p'
  const candidates = legal.filter(
    (mv) =>
      mv.piece === piece &&
      mv.to === to &&
      (!file || mv.from[0] === file) &&
      (!rank || mv.from[1] === rank) &&
      (mv.promotion ?? '') === (promo?.toLowerCase() ?? ''),
  )
  if (candidates.length === 1) return { ok: true, move: candidates[0], annotation, suffix, written: clean }
  if (candidates.length > 1) {
    return {
      ok: false,
      message: `ambiguous: "${token}" could be ${candidates.map((c) => c.san).sort().join(' or ')}`,
    }
  }
  const sameTarget = legal.filter((mv) => mv.to === to).map((mv) => mv.san)
  return {
    ok: false,
    message:
      `illegal in this position` +
      (sameTarget.length ? ` (legal moves to ${to}: ${sameTarget.join(', ')})` : ` (no legal move reaches ${to})`),
  }
}

interface CompileResult {
  theory: Theory | null
  issues: Issue[]
}

const SIDES: Side[] = ['white', 'black']
const KINDS: Kind[] = ['gambit', 'trap', 'opening']

/** Compiles one theory file. `id` is usually the file name without extension. */
export function compileTheorySource(id: string, raw: unknown): CompileResult {
  const issues: Issue[] = []
  const src = raw as Partial<TheorySource> | null
  const theoryName = (src && typeof src.name === 'string' && src.name) || id
  const fail = (message: string): CompileResult => ({
    theory: null,
    issues: [...issues, { level: 'error', theory: theoryName, variation: '', message }],
  })

  if (!src || typeof src !== 'object') return fail('file is empty or not a YAML mapping')
  if (typeof src.name !== 'string' || !src.name.trim()) return fail('missing "name"')
  if (!SIDES.includes(src.side as Side)) return fail('"side" must be white or black')
  if (src.kind !== undefined && !KINDS.includes(src.kind)) return fail(`"kind" must be one of ${KINDS.join(', ')}`)
  if (typeof src.moves !== 'string' || !src.moves.trim()) return fail('missing "moves"')
  if (!src.short) {
    issues.push({ level: 'warning', theory: theoryName, variation: '', message: 'no "short" name; using "name" for arrow labels' })
  }

  const variations: Variation[] = []

  const walk = (node: BranchSource, prefix: Ply[], startPly: number, labels: string[]) => {
    const varName = labels.length ? labels.join(' › ') : 'Main line'
    const game = new Chess()
    for (const p of prefix) game.move({ from: p.uci.slice(0, 2), to: p.uci.slice(2, 4), promotion: p.uci[4] })

    const line = [...prefix]
    const tokens = tokenize(node.moves ?? '')
    if (!tokens.length) {
      issues.push({ level: 'error', theory: theoryName, variation: varName, message: 'branch has no moves' })
      return
    }
    for (const tok of tokens) {
      const plyIndex = line.length
      const where = { theory: theoryName, variation: varName, move: moveLabel(plyIndex, tok.text), ply: plyIndex + 1 }
      if (tok.numberedPly !== undefined && tok.numberedPly !== plyIndex) {
        issues.push({
          level: 'error',
          ...where,
          move: moveLabel(tok.numberedPly, tok.text),
          message: `move number is wrong: this is really ${moveLabel(plyIndex, tok.text)}`,
        })
        return
      }
      const r = resolveSan(game, tok.text)
      if (!r.ok) {
        issues.push({ level: 'error', ...where, message: r.message })
        return
      }
      game.move(r.move)
      const bareSan = r.move.san.replace(/[+#]$/, '')
      if (bareSan !== r.written) {
        issues.push({ level: 'warning', ...where, message: `written as "${r.written}", standard notation is "${bareSan}"` })
      }
      const actual = game.isCheckmate() ? '#' : game.inCheck() ? '+' : ''
      if (r.suffix && r.suffix !== actual) {
        issues.push({
          level: r.suffix === '#' ? 'error' : 'warning',
          ...where,
          message: r.suffix === '#' ? 'marked as checkmate but it is not mate' : `marked "${r.suffix}" but the move gives "${actual || 'no check'}"`,
        })
      }
      line.push({
        san: r.move.san,
        uci: r.move.from + r.move.to + (r.move.promotion ?? ''),
        display: r.move.san + r.annotation,
        color: r.move.color,
      })
    }

    const end = line.length
    const children = (node.branches ?? []).map((b, i) => {
      const first = tokenize(b?.moves ?? '')[0]
      return { b, i, fork: first?.numberedPly, firstText: first?.text ?? '' }
    })
    // A line is a variation of its own unless a branch picks up exactly where it ends.
    if (!children.some((c) => c.fork === end)) variations.push({ labels, plies: line })
    for (const c of children) {
      const childLabels = [...labels, c.b?.label || `Branch ${c.i + 1}`]
      const childName = childLabels.join(' › ')
      if (c.fork === undefined) {
        issues.push({ level: 'error', theory: theoryName, variation: childName, message: 'a branch must start with a move number, e.g. "11... Rxh6" or "12. Qg8#"' })
        continue
      }
      if (c.fork < startPly || c.fork > end) {
        issues.push({
          level: 'error',
          theory: theoryName,
          variation: childName,
          move: moveLabel(c.fork, c.firstText),
          message: `branch starts at ${moveLabel(c.fork, '…')} but its parent line covers plies ${startPly + 1}–${end + 1}`,
        })
        continue
      }
      walk(c.b, line.slice(0, c.fork), c.fork, childLabels)
    }
  }

  walk(src as BranchSource, [], 0, [])

  const seen = new Map<string, string>()
  for (const v of variations) {
    const key = v.plies.map((p) => p.uci).join(' ')
    const name = v.labels.join(' › ') || 'Main line'
    if (seen.has(key)) {
      issues.push({ level: 'warning', theory: theoryName, variation: name, message: `duplicates variation "${seen.get(key)}"` })
    } else seen.set(key, name)
  }

  if (issues.some((i) => i.level === 'error')) return { theory: null, issues }
  return {
    theory: {
      id,
      name: src.name.trim(),
      short: (src.short ?? src.name).trim(),
      side: src.side as Side,
      kind: src.kind ?? 'trap',
      description: src.description?.trim(),
      variations,
    },
    issues,
  }
}

/** Compiles a set of YAML files keyed by path. Returns theories (sorted by name) and all issues. */
export function compileRepertoire(files: Record<string, string>): { theories: Theory[]; issues: Issue[] } {
  const theories: Theory[] = []
  const issues: Issue[] = []
  for (const [path, text] of Object.entries(files)) {
    const id = path.split(/[\\/]/).pop()!.replace(/\.ya?ml$/, '')
    let raw: unknown
    try {
      raw = parseYaml(text)
    } catch (e) {
      issues.push({ level: 'error', theory: id, variation: '', message: `YAML syntax error: ${(e as Error).message}` })
      continue
    }
    const r = compileTheorySource(id, raw)
    issues.push(...r.issues)
    if (r.theory) theories.push(r.theory)
  }
  const ids = new Set<string>()
  for (const t of theories) {
    if (ids.has(t.id)) issues.push({ level: 'error', theory: t.name, variation: '', message: `duplicate id "${t.id}" (file names must be unique)` })
    ids.add(t.id)
  }
  theories.sort((a, b) => a.name.localeCompare(b.name))
  return { theories, issues }
}
