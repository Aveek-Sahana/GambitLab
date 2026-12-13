import { describe, expect, it } from 'vitest'
import { compileRepertoire, compileTheorySource, tokenize } from '../src/data/compile'
import { formatIssue } from '../src/data/types'
import { loadDir } from './helpers'

describe('repertoire files', () => {
  it('every theory replays legally with no errors', () => {
    const { theories, issues } = compileRepertoire(loadDir('repertoire/white', 'repertoire/black', 'e2e/fixtures'))
    expect(issues.filter((i) => i.level === 'error').map(formatIssue)).toEqual([])
    expect(theories.length).toBeGreaterThanOrEqual(5)
    expect(new Set(theories.map((t) => t.side))).toEqual(new Set(['white', 'black']))
  })
})

describe('Scotch Gambit', () => {
  const { theories } = compileRepertoire(loadDir('repertoire/white'))
  const scotch = theories.find((t) => t.id === 'scotch-gambit')!

  it('is one theory with two variations sharing 21 plies', () => {
    expect(scotch.variations).toHaveLength(2)
    const [a, b] = scotch.variations
    expect(a.plies.slice(0, 21).map((p) => p.uci)).toEqual(b.plies.slice(0, 21).map((p) => p.uci))
    expect(a.plies[20].san).toBe('Bxh6')
    expect(a.plies.map((p) => p.san).slice(21)).toEqual(['Rxh6', 'Qg8#'])
    expect(b.plies.map((p) => p.san).slice(21)).toEqual(['gxh6', 'Qh5+', 'Kf8', 'Rf4+', 'Kg8', 'Qf7#'])
  })

  it('keeps O-O! as display only', () => {
    const castle = scotch.variations[0].plies[8]
    expect(castle.san).toBe('O-O')
    expect(castle.display).toBe('O-O!')
    expect(castle.uci).toBe('e1g1')
  })
})

describe('tokenize', () => {
  it('reads glued and spaced move numbers', () => {
    expect(tokenize('11...Rxh6 12. Qg8#')).toEqual([
      { text: 'Rxh6', numberedPly: 21 },
      { text: 'Qg8#', numberedPly: 22 },
    ])
  })
})

describe('validation messages', () => {
  const compile = (moves: string, branches?: unknown) =>
    compileTheorySource('t', { name: 'Test', short: 'T', side: 'white', moves, branches })

  it('names theory, variation and move for an illegal move', () => {
    const r = compile('1. e4 e5', [{ label: 'Bad', moves: '2. Nf3 Nc6 3. Bb6' }])
    expect(r.theory).toBeNull()
    expect(formatIssue(r.issues[0])).toBe(
      'ERROR: Test › Bad › 3. Bb6 (ply 5): illegal in this position (no legal move reaches b6)',
    )
  })

  it('reports ambiguous notation with candidates', () => {
    // Knights on b1 and f3 can both reach d2.
    const r = compile('1. e4 e5 2. Nf3 Nc6 3. d3 d6 4. Nd2')
    expect(r.issues[0].message).toBe('ambiguous: "Nd2" could be Nbd2 or Nfd2')
    expect(r.issues[0].move).toBe('4. Nd2')
  })

  it('rejects a false mate claim', () => {
    const r = compile('1. e4 e5 2. Qh5#')
    expect(r.issues[0].message).toBe('marked as checkmate but it is not mate')
  })

  it('rejects a wrong move number', () => {
    const r = compile('1. e4 e5 3. Nf3')
    expect(r.issues[0].message).toMatch(/move number is wrong/)
  })

  it('rejects a branch that starts outside its parent', () => {
    const r = compile('1. e4 e5', [{ label: 'Far', moves: '5. Nf3' }])
    expect(r.issues[0].message).toMatch(/branch starts at 5\./)
  })

  it('a branch forking mid-line keeps the parent as its own variation', () => {
    const r = compile('1. e4 e5 2. Nf3 Nc6', [{ label: 'Alt', moves: '1... c5' }])
    expect(r.theory!.variations.map((v) => v.plies.map((p) => p.san).join(' '))).toEqual(['e4 e5 Nf3 Nc6', 'e4 c5'])
  })
})
