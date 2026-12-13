import { describe, expect, it } from 'vitest'
import { compileRepertoire } from '../src/data/compile'
import { forkOptions, groupArrows, matchTheories } from '../src/logic/match'
import { loadDir, loadRepertoire, play } from './helpers'

const theories = loadRepertoire()
const ids = (side: 'white' | 'black', moves: string) => matchTheories(theories, side, play(moves)).map((m) => m.theory.id)

describe('matching', () => {
  it('shows every theory for the side at the start', () => {
    expect(ids('white', '')).toEqual(theories.filter((t) => t.side === 'white').map((t) => t.id))
    expect(ids('black', '')).toEqual(theories.filter((t) => t.side === 'black').map((t) => t.id))
  })

  it('filters by exact move order including replies (acceptance 1)', () => {
    expect(ids('white', 'e4 d5')).not.toContain('scotch-gambit')
    const m = matchTheories(theories, 'white', play('e4 e5')).find((x) => x.theory.id === 'scotch-gambit')!
    expect(m.next.map((p) => p.san)).toEqual(['Nf3'])
  })

  it('keeps one card at the fork and offers both captures', () => {
    const h = play('e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 O-O Nxe4 Nc3 dxc3 Bxf7+ Kxf7 Qd5+ Ke8 Re1 Be7 Rxe4 h6 Bxh6')
    const ms = matchTheories(theories, 'white', h)
    expect(ms.map((m) => m.theory.id)).toEqual(['scotch-gambit'])
    expect(ms[0].next.map((p) => p.san).sort()).toEqual(['Rxh6', 'gxh6'])
    expect(ms[0].complete).toBe(false)

  })

  it('marks completion and drops the theory after its last move', () => {
    const line = 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 dxe5 Qxg4'
    const m = matchTheories(theories, 'white', play(line)).find((x) => x.theory.id === 'legals-mate')!
    expect(m.complete).toBe(true)
    expect(m.next).toEqual([])
    expect(ids('white', `${line} Nf6`)).not.toContain('legals-mate')
  })
})

describe('arrows', () => {
  it('one arrow per distinct move, labelled with the theory count', () => {
    const arrows = groupArrows(matchTheories(theories, 'white', []))
    const white = theories.filter((t) => t.side === 'white').length
    expect(arrows).toHaveLength(1)
    expect(arrows[0]).toMatchObject({ from: 'e2', to: 'e4', label: String(white) })
  })

  it('two Nf3 entries give one g1-f3 arrow labelled 2 (acceptance 2)', () => {
    const fixture = compileRepertoire(loadDir('e2e/fixtures', 'repertoire/white')).theories.filter((t) =>
      ['scotch-gambit', 'test-nf3-entry'].includes(t.id),
    )
    const arrows = groupArrows(matchTheories(fixture, 'white', play('e4 e5')))
    expect(arrows).toEqual([expect.objectContaining({ from: 'g1', to: 'f3', label: '2', theoryIds: ['scotch-gambit', 'test-nf3-entry'] })])
  })

  it('two variations of one theory count once and use its short name', () => {
    const arrows = groupArrows(matchTheories(theories, 'white', play('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6')))
    expect(arrows).toEqual([expect.objectContaining({ from: 'f3', to: 'e5', label: 'Légal', theoryIds: ['legals-mate'] })])
  })

  it('after each Scotch capture the queen arrow points to the mate route (acceptance 3)', () => {
    const base = 'e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 O-O Nxe4 Nc3 dxc3 Bxf7+ Kxf7 Qd5+ Ke8 Re1 Be7 Rxe4 h6 Bxh6'
    expect(groupArrows(matchTheories(theories, 'white', play(`${base} Rxh6`)))[0]).toMatchObject({ from: 'd5', to: 'g8' })
    expect(groupArrows(matchTheories(theories, 'white', play(`${base} gxh6`)))[0]).toMatchObject({ from: 'd5', to: 'h5' })
  })
})

describe('forkOptions', () => {
  it('lists both Black replies at the Scotch fork', () => {
    const scotch = theories.find((t) => t.id === 'scotch-gambit')!
    const opts = forkOptions(scotch, scotch.variations[0].plies, 21)
    expect(opts.map((o) => o.ply.san)).toEqual(['Rxh6', 'gxh6'])
    expect(forkOptions(scotch, scotch.variations[0].plies, 5)).toHaveLength(1)
  })
})

describe('label placement', async () => {
  const { labelPoint, squareCenter } = await import('../src/logic/boardGeometry')
  const start = new Set(['a1','b1','c1','d1','e1','f1','g1','h1','a2','b2','c2','d2','e2','f2','g2','h2'])

  it('never covers the moving piece, even when a wide label meets a one-square move', () => {
    // A wide label on a small phone board: ~1.7 squares wide.
    const occ = new Set(['e4', 'f8', 'g1'])
    const [x, y] = labelPoint('e4', 'f4', 'white', occ, 170, 70)
    const [ex] = squareCenter('e4', 'white')
    expect(x - 85).toBeGreaterThanOrEqual(ex + 50) // left edge clear of e4
    expect(y).toBeGreaterThan(0)
  })

  it('moves a two-square-wide label off the rook on a one-square Re1', () => {
    const occ = new Set(['a1', 'c1', 'g1', 'f1', 'a2', 'b2', 'c2', 'f2', 'g2', 'h2', 'c3', 'd5', 'e4', 'h6'])
    const [x] = labelPoint('f1', 'e1', 'white', occ, 194, 91)
    expect(x + 97).toBeLessThanOrEqual(500) // right edge clear of f1
  })

  it('keeps an ordinary label on the shaft over an empty square', () => {
    const [x, y] = labelPoint('e2', 'e4', 'white', start)
    expect(x).toBe(450)
    expect(y).toBeGreaterThan(500)
    expect(y).toBeLessThan(600)
  })
})

describe('label collisions', async () => {
  const { placeLabels } = await import('../src/logic/boardGeometry')
  const start = new Set(
    ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].flatMap((f) => [`${f}1`, `${f}2`, `${f}7`, `${f}8`]),
  )
  // Desktop-sized labels for names like "Scotch" (~1.5 squares wide).
  const req = (from: string, to: string) => ({ from, to, w: 160, h: 62, vw: 148, vh: 38 })

  for (const orientation of ['white', 'black'] as const) {
    it(`keeps four crowded first-move labels apart (${orientation} at the bottom)`, () => {
      const arrows = [req('e2', 'e4'), req('d2', 'd4'), req('c2', 'c4'), req('g1', 'f3')]
      const pts = placeLabels(arrows, orientation, start)
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++) {
          const apart = Math.abs(pts[i][0] - pts[j][0]) >= 148 || Math.abs(pts[i][1] - pts[j][1]) >= 38
          expect(apart, `labels ${i} and ${j} overlap: ${pts[i]} vs ${pts[j]}`).toBe(true)
        }
    })
  }
})
