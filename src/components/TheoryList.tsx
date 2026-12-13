import { AnimatePresence, motion } from 'motion/react'
import type { Side } from '../data/types'
import type { TheoryMatch } from '../logic/match'
import { colorName, moveNumber } from '../logic/notation'

interface Props {
  matches: TheoryMatch[]
  mode: Side
  myTurn: boolean
  plyCount: number
  /** Arrow color for a next-move UCI (only on my turn). */
  arrowColor: (uci: string) => string | undefined
  starredIds: Set<string>
  totalForSide: number
  onOpen: (m: TheoryMatch) => void
  onUndo: () => void
}

const KIND_LABEL = { gambit: 'Gambit', trap: 'Trap', opening: 'Opening' }

export function TheoryList({ matches, mode, myTurn, plyCount, arrowColor, starredIds, totalForSide, onOpen, onUndo }: Props) {
  return (
    <section className="repertoire" aria-labelledby="rep-title">
      <header className="repertoire__head">
        <h2 id="rep-title">
          {mode === 'white' ? 'White' : 'Black'} repertoire
        </h2>
        <p className="repertoire__count" aria-live="polite" data-testid="match-count">
          <strong>{matches.length}</strong> of {totalForSide} {totalForSide === 1 ? 'line' : 'lines'} in reach
        </p>
      </header>

      <ul className="cards">
        <AnimatePresence mode="popLayout" initial={false}>
          {matches.map((m) => {
            const starred = starredIds.has(m.theory.id)
            const longest = Math.max(...m.variations.map((v) => v.plies.length))
            const nextColor = myTurn ? m.next.map((p) => arrowColor(p.uci)).find(Boolean) : undefined
            return (
              <motion.li
                key={m.theory.id}
                layout
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7, rotate: -7, x: 48, transition: { duration: 0.2, ease: [0.5, 0, 0.75, 0] } }}
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                className="cards__item"
              >
                <button
                  type="button"
                  className={`card${starred ? ' is-starred' : ''}${m.complete ? ' is-complete' : ''}`}
                  style={nextColor ? { ['--link-color' as string]: nextColor } : undefined}
                  data-testid="theory-card"
                  data-theory-id={m.theory.id}
                  data-starred={starred}
                  data-complete={m.complete}
                  onClick={() => onOpen(m)}
                  aria-label={`${m.theory.name}${starred ? ', starred' : ''}${m.complete ? ', complete' : ''}. Open guide.`}
                >
                  <span className="card__top">
                    <span className={`tag tag--${m.theory.kind}`}>{KIND_LABEL[m.theory.kind]}</span>
                    {m.theory.variations.length > 1 && (
                      <span className="tag tag--ghost">{m.theory.variations.length} branches</span>
                    )}
                    {starred && (
                      <span className="card__star" aria-hidden="true" data-testid="card-star">
                        ★
                      </span>
                    )}
                  </span>
                  <span className="card__name">{m.theory.name}</span>
                  {m.theory.description && <span className="card__desc">{m.theory.description}</span>}
                  <span className="card__next" data-testid="card-next">
                    {m.complete && (
                      <span className="chip chip--done" data-testid="card-complete">
                        ✓ Complete
                      </span>
                    )}
                    {m.next.length > 0 && (
                      <span className="card__next-label">{myTurn ? 'Next' : `${colorName(m.next[0].color)} replies`}</span>
                    )}
                    {m.next.map((p) => (
                      <span
                        key={p.uci}
                        className={`chip notation ${myTurn ? 'chip--mine' : 'chip--theirs'}`}
                        style={myTurn ? { ['--chip-color' as string]: arrowColor(p.uci) } : undefined}
                        data-san={p.san}
                      >
                        {moveNumber(plyCount)} {p.display}
                      </span>
                    ))}
                  </span>
                  <span className="card__progress" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, (plyCount / longest) * 100)}%` }} />
                  </span>
                </button>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>

      {matches.length === 0 && (
        <motion.div
          className="empty"
          role="status"
          data-testid="no-matches"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <p className="empty__title">No matching lines</p>
          <p className="empty__body">
            {totalForSide === 0
              ? `No ${mode} theories saved yet.`
              : 'You have left every saved line. The board is still yours to explore.'}
          </p>
          {plyCount > 0 && (
            <button type="button" className="btn btn--primary" onClick={onUndo}>
              ↶ Undo last move
            </button>
          )}
        </motion.div>
      )}
    </section>
  )
}
