import type { PlayedMove } from '../logic/match'
import { moveNumber } from '../logic/notation'

/** Compact history under the board: "1. e4 e5 2. Nf3 …", my moves emphasised. */
export function MoveStrip({ history, mine }: { history: PlayedMove[]; mine: 'w' | 'b' }) {
  if (!history.length) return <p className="movestrip movestrip--empty">No moves yet. The board is set.</p>
  return (
    <ol className="movestrip notation" aria-label="Moves played" data-testid="history">
      {history.map((m, i) => {
        const color = i % 2 === 0 ? 'w' : 'b'
        return (
          <li key={i} className={`ply ${color === mine ? 'ply--mine' : 'ply--theirs'}${i === history.length - 1 ? ' is-current' : ''}`}>
            {(i % 2 === 0) && <span className="movestrip__num">{moveNumber(i)}</span>}
            {m.san}
          </li>
        )
      })}
    </ol>
  )
}
