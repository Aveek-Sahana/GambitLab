import { theories as repoTheories } from '@repertoire'
import { Chess } from 'chess.js'
import { MotionConfig } from 'motion/react'
import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import type { BoardArrow } from './components/ArrowOverlay'
import { Board, type BoardMove } from './components/Board'
import { Editor } from './components/Editor'
import { Guide } from './components/Guide'
import { Header } from './components/Header'
import { MoveStrip } from './components/MoveStrip'
import { TheoryList } from './components/TheoryList'
import { compileRepertoire } from './data/compile'
import { localSources, useLocalFiles } from './data/localTheories'
import type { Side } from './data/types'
import { forkOptions, groupArrows, matchTheories, sideToColor, type PlayedMove, type TheoryMatch } from './logic/match'
import { colorName } from './logic/notation'
import { initialState, reducer } from './state/store'

/** Arrow colors per mode; cards reuse them so an arrow and its cards read as one. */
const PALETTES: Record<Side, string[]> = {
  white: ['#e8590c', '#1971c2', '#2b8a3e', '#ae3ec9', '#c2255c', '#0c8599'],
  black: ['#ffd43b', '#63e6be', '#ff8787', '#74c0fc', '#e599f7', '#a9e34b'],
}

function replay(moves: readonly { uci: string }[]): Chess {
  const g = new Chess()
  for (const m of moves) g.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] })
  return g
}

const lastOf = (moves: readonly { uci: string }[]) => {
  const m = moves[moves.length - 1]
  return m ? { from: m.uci.slice(0, 2), to: m.uci.slice(2, 4) } : undefined
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState)
  // Lines saved in this browser join the repertoire; one with a repo theory's id replaces it.
  const localFiles = useLocalFiles()
  const theories = useMemo(() => {
    const local = compileRepertoire(localSources(localFiles)).theories
    const ids = new Set(local.map((t) => t.id))
    return [...repoTheories.filter((t) => !ids.has(t.id)), ...local].sort((a, b) => a.name.localeCompare(b.name))
  }, [localFiles])
  const { mode, history, starredUci, preview } = state
  const myColor = sideToColor(mode)
  const [editing, setEditing] = useState(() => localStorage.getItem('gambitlab.editing') === '1')
  const [editorSide, setEditorSide] = useState<Side>('white')

  useEffect(() => {
    localStorage.setItem('gambitlab.editing', editing ? '1' : '0')
  }, [editing])
  useEffect(() => {
    document.documentElement.dataset.mode = editing ? editorSide : mode
  }, [mode, editing, editorSide])

  // ----- Exploration (never changed by the preview) -----
  const game = useMemo(() => replay(history), [history])
  const matches = useMemo(() => matchTheories(theories, mode, history), [theories, mode, history])
  const totalForSide = useMemo(() => theories.filter((t) => t.side === mode).length, [theories, mode])
  const myTurn = game.turn() === myColor
  const groups = useMemo(() => (myTurn ? groupArrows(matches) : []), [myTurn, matches])
  const palette = PALETTES[mode]
  const colorFor = useCallback(
    (uci: string) => {
      const g = groups.find((x) => x.uci === uci)
      return g ? palette[g.colorIndex % palette.length] : undefined
    },
    [groups, palette],
  )
  const starredIds = useMemo(
    () => new Set(groups.find((g) => g.uci === starredUci)?.theoryIds ?? []),
    [groups, starredUci],
  )

  // ----- Preview (a separate line layered on top) -----
  const previewTheory = preview ? theories.find((t) => t.id === preview.theoryId) : undefined
  const previewPlies = previewTheory && preview ? previewTheory.variations[preview.variationIndex].plies : undefined
  const previewShown = useMemo(
    () => (previewPlies && preview ? previewPlies.slice(0, preview.cursor) : undefined),
    [previewPlies, preview],
  )
  const previewGame = useMemo(() => (previewShown ? replay(previewShown) : undefined), [previewShown])

  const boardArrows: BoardArrow[] = useMemo(() => {
    if (previewTheory && previewPlies && preview) {
      const chosen = previewPlies[preview.cursor]
      return forkOptions(previewTheory, previewPlies, preview.cursor).map((o) => ({
        uci: o.ply.uci,
        from: o.ply.uci.slice(0, 2),
        to: o.ply.uci.slice(2, 4),
        color: 'var(--accent)',
        ghost: o.ply.uci !== chosen?.uci,
      }))
    }
    return groups.map((g) => ({
      uci: g.uci,
      from: g.from,
      to: g.to,
      label: g.label,
      color: palette[g.colorIndex % palette.length],
      description: `${g.san} for ${g.theoryIds.map((id) => theories.find((t) => t.id === id)?.name).join(', ')}`,
    }))
  }, [previewTheory, previewPlies, preview, groups, palette, theories])

  const onMove = (m: BoardMove) => {
    const probe = new Chess(game.fen())
    try {
      const mv = probe.move(m)
      dispatch({ type: 'move', move: { san: mv.san, uci: mv.from + mv.to + (mv.promotion ?? '') } satisfies PlayedMove })
    } catch {
      /* illegal: the board already snaps back */
    }
  }

  const openGuide = (m: TheoryMatch) => {
    const variationIndex = m.theory.variations.indexOf(m.variations[0])
    dispatch({ type: 'openPreview', theoryId: m.theory.id, variationIndex })
  }

  // Keyboard: ← undo / → redo while exploring; ←/→ step and Esc close while previewing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return
      if (preview && previewPlies) {
        if (e.key === 'ArrowRight') dispatch({ type: 'previewSeek', cursor: preview.cursor + 1, max: previewPlies.length })
        else if (e.key === 'ArrowLeft') dispatch({ type: 'previewSeek', cursor: preview.cursor - 1, max: previewPlies.length })
        else if (e.key === 'Escape') dispatch({ type: 'closePreview' })
        else return
        e.preventDefault()
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.altKey) {
        dispatch({ type: e.key === 'ArrowLeft' ? 'undo' : 'redo' })
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [preview, previewPlies])

  const opponent = colorName(myColor === 'w' ? 'b' : 'w')
  const cue = preview
    ? { tone: 'preview', text: 'Previewing. Your own board is saved and comes back when you close the guide.' }
    : game.isCheckmate()
      ? { tone: 'done', text: `Checkmate! ${colorName(game.turn() === 'w' ? 'b' : 'w')} wins.` }
      : mode === 'black' && history.length === 0
        ? { tone: 'prompt', text: 'Enter White’s first move to begin.' }
        : matches.length === 0
          ? { tone: 'off', text: 'Off book. Undo to get back to your lines.' }
          : myTurn
            ? groups.length
              ? { tone: 'mine', text: `Your move. ${groups.length === 1 ? 'One move keeps' : `${groups.length} moves keep`} your lines alive. Tap a label to star its cards.` }
              : { tone: 'done', text: 'Every matching line is complete.' }
            : { tone: 'theirs', text: `Play ${opponent}’s reply.` }

  const shownGame = previewGame ?? game

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        <Header
          mode={mode}
          canUndo={history.length > 0}
          canRedo={state.redo.length > 0}
          canReset={history.length > 0 || !!preview}
          locked={!!preview}
          onMode={(m) => dispatch({ type: 'setMode', mode: m })}
          onUndo={() => dispatch({ type: 'undo' })}
          onRedo={() => dispatch({ type: 'redo' })}
          onReset={() => dispatch({ type: 'reset' })}
          editing={editing}
          onEdit={setEditing}
        />
        {editing ? (
          <Editor onSide={setEditorSide} />
        ) : (
        <main className="desk">
          <section className="desk__board" aria-label="Chessboard">
            <Board
              fen={shownGame.fen()}
              orientation={mode}
              interactive={!preview}
              lastMove={lastOf(previewShown ?? history)}
              arrows={boardArrows}
              starredUci={preview ? null : starredUci}
              onArrowTap={(uci) => dispatch({ type: 'toggleStar', uci })}
              onMove={onMove}
            />
            <p className={`cue cue--${cue.tone}`} role="status" data-testid="cue">
              {cue.text}
            </p>
            <MoveStrip history={history} mine={myColor} />
          </section>
          <aside className="desk__side">
            {previewTheory && preview ? (
              <Guide
                theory={previewTheory}
                variationIndex={preview.variationIndex}
                cursor={preview.cursor}
                historyLength={history.length}
                onSeek={(cursor) => dispatch({ type: 'previewSeek', cursor, max: previewPlies!.length })}
                onChoose={(variationIndex, cursor) => dispatch({ type: 'previewChoose', variationIndex, cursor })}
                onClose={() => dispatch({ type: 'closePreview' })}
              />
            ) : (
              <TheoryList
                matches={matches}
                mode={mode}
                myTurn={myTurn}
                plyCount={history.length}
                arrowColor={colorFor}
                starredIds={starredIds}
                totalForSide={totalForSide}
                onOpen={openGuide}
                onUndo={() => dispatch({ type: 'undo' })}
              />
            )}
          </aside>
        </main>
        )}
        <footer className="footnote">
          Lines live in <code>repertoire/*.yaml</code>. Every move is checked against the rules before it ships.
        </footer>
      </div>
    </MotionConfig>
  )
}
