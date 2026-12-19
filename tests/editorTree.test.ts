import { Chess } from 'chess.js'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { compileTheorySource } from '../src/data/compile'
import type { Theory, TheorySource } from '../src/data/types'
import {
  addMove,
  deleteNode,
  docFromSource,
  emptyDoc,
  promoteNode,
  slugify,
  toSource,
  toYaml,
  type EditorDoc,
  type EditorNode,
} from '../src/logic/editorTree'
import { loadDir } from './helpers'

const lines = (t: Theory) =>
  t.variations
    .map((v) => v.plies.map((p) => p.display).join(' '))
    .sort()

/** Plays SAN moves after `fromId` and returns the doc and the last node id. */
function play(doc: EditorDoc, fromId: number, sans: string): { doc: EditorDoc; id: number } {
  // Rebuild the position of fromId by walking the tree.
  const find = (n: EditorNode, path: EditorNode[]): EditorNode[] | null => {
    if (n.id === fromId) return path
    for (const c of n.children) {
      const p = find(c, [...path, c])
      if (p) return p
    }
    return null
  }
  const g = new Chess()
  for (const n of find(doc.root, []) ?? []) g.move(n.san)
  let root = doc.root
  let id = fromId
  for (const s of sans.split(/\s+/).filter(Boolean)) {
    const m = g.move(s)
    const r = addMove(root, id, m.san, m.from + m.to + (m.promotion ?? ''))
    root = r.root
    id = r.id
  }
  return { doc: { ...doc, root }, id }
}

const compile = (doc: EditorDoc) => {
  const r = compileTheorySource('t', parse(toYaml(doc)))
  expect(r.issues.filter((i) => i.level === 'error')).toEqual([])
  return r.theory!
}

describe('editor round trip', () => {
  const files = loadDir('repertoire/white', 'repertoire/black')
  for (const [path, text] of Object.entries(files)) {
    it(`${path} survives open → save unchanged`, () => {
      const src = parse(text) as TheorySource
      const before = compileTheorySource('t', src).theory!
      const after = compile(docFromSource(src))
      expect(lines(after)).toEqual(lines(before))
      expect(after.variations.map((v) => v.labels.join(' › ')).sort()).toEqual(
        before.variations.map((v) => v.labels.join(' › ')).sort(),
      )
    })
  }
})

describe('recording on the board', () => {
  const base = (): EditorDoc => ({ ...emptyDoc(), meta: { name: 'T', short: 'T', side: 'white', kind: 'trap', description: '' } })

  it('records a single line', () => {
    const b = base()
    const d = play(b, b.root.id, 'e4 e5 Nf3 Nc6').doc
    expect(toSource(d)!.moves).toBe('1. e4 e5 2. Nf3 Nc6')
    expect(toSource(d)!.branches).toBeUndefined()
  })

  it('playing a different move earlier creates a labeled branch at that ply', () => {
    let d = base()
    const r1 = play(d, d.root.id, 'e4 e5 Nf3')
    d = r1.doc
    const e5 = d.root.children[0].children[0].id
    d = play(d, e5, 'Bc4 Nf6').doc
    const src = toSource(d)!
    expect(src.moves).toBe('1. e4 e5 2. Nf3')
    expect(src.branches).toEqual([{ label: 'If White plays Bc4', moves: '2. Bc4 Nf6' }])
    const t = compile(d)
    expect(lines(t)).toEqual(['e4 e5 Bc4 Nf6', 'e4 e5 Nf3'])
  })

  it('replaying a recorded move reuses it instead of duplicating', () => {
    let d = base()
    d = play(d, d.root.id, 'e4 e5').doc
    d = play(d, d.root.id, 'e4 e5 Nf3').doc
    expect(lines(compile(d))).toEqual(['e4 e5 Nf3'])
  })

  it('promote swaps which move continues the line', () => {
    let d = base()
    d = play(d, d.root.id, 'e4 e5').doc
    const e4 = d.root.children[0].id
    const c5 = play(d, e4, 'c5')
    d = c5.doc
    d = { ...d, root: promoteNode(d.root, c5.id) }
    const src = toSource(d)!
    expect(src.moves).toBe('1. e4 c5')
    expect(src.branches?.[0]).toMatchObject({ label: 'If Black plays e5', moves: '1... e5' })
  })

  it('delete removes the move and everything after it', () => {
    let d = base()
    const r = play(d, d.root.id, 'e4 e5 Nf3 Nc6')
    d = r.doc
    const nf3 = d.root.children[0].children[0].children[0].id
    d = { ...d, root: deleteNode(d.root, nf3).root }
    expect(toSource(d)!.moves).toBe('1. e4 e5')
  })

  it('keeps annotations and description', () => {
    const src: TheorySource = { name: 'X', side: 'white', description: 'Hi', moves: '1. e4 e5 2. Qh5!? Nc6 3. Bc4 Nf6?? 4. Qxf7#' }
    const out = toSource(docFromSource(src))!
    expect(out.moves).toBe('1. e4 e5 2. Qh5!? Nc6 3. Bc4 Nf6?? 4. Qxf7#')
    expect(out.description).toBe('Hi')
  })

  it('slugify makes file names', () => {
    expect(slugify('Scandinavian Légal Trap')).toBe('scandinavian-legal-trap')
    expect(slugify('Anti Fried Liver: The Fritz Trap')).toBe('anti-fried-liver-the-fritz-trap')
  })
})
