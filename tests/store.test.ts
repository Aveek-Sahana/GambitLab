import { describe, expect, it } from 'vitest'
import { initialState, reducer, type Action, type State } from '../src/state/store'
import { play } from './helpers'

const [e4, e5, nf3, d5] = [...play('e4 e5 Nf3'), ...play('d4 d5').slice(1)]
const run = (...actions: Action[]): State => actions.reduce(reducer, initialState)
const sans = (s: State) => s.history.map((m) => m.san).join(' ')
const move = (m: typeof e4): Action => ({ type: 'move', move: m })

describe('undo / redo', () => {
  it('redo replays undone moves in order', () => {
    const s = run(move(e4), move(e5), move(nf3), { type: 'undo' }, { type: 'undo' })
    expect(sans(s)).toBe('e4')
    expect(sans(reducer(s, { type: 'redo' }))).toBe('e4 e5')
    expect(sans(run(move(e4), move(e5), move(nf3), { type: 'undo' }, { type: 'undo' }, { type: 'redo' }, { type: 'redo' }))).toBe('e4 e5 Nf3')
  })

  it('a different move after undo clears redo', () => {
    const s = run(move(e4), move(e5), { type: 'undo' }, move(d5))
    expect(s.redo).toEqual([])
    expect(reducer(s, { type: 'redo' })).toBe(s)
  })

  it('replaying the undone move by hand keeps the rest of the redo stack', () => {
    const s = run(move(e4), move(e5), move(nf3), { type: 'undo' }, { type: 'undo' }, move(e5))
    expect(s.redo.map((m) => m.san)).toEqual(['Nf3'])
  })

  it('redo with nothing undone does nothing; reset clears it', () => {
    expect(run(move(e4), { type: 'redo' }).history).toHaveLength(1)
    expect(run(move(e4), { type: 'undo' }, { type: 'reset' }).redo).toEqual([])
  })

  it('is ignored while the guide is open', () => {
    const s = run(move(e4), { type: 'undo' }, { type: 'openPreview', theoryId: 'x', variationIndex: 0 })
    expect(reducer(s, { type: 'redo' })).toBe(s)
  })
})
