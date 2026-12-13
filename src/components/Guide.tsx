import { motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import type { Theory } from '../data/types'
import { forkOptions, sideToColor } from '../logic/match'
import { colorName, moveNumber } from '../logic/notation'

interface Props {
  theory: Theory
  variationIndex: number
  cursor: number
  /** Plies already played on the exploration board ("your position"). */
  historyLength: number
  onSeek: (cursor: number) => void
  onChoose: (variationIndex: number, cursor: number) => void
  onClose: () => void
}

export function Guide({ theory, variationIndex, cursor, historyLength, onSeek, onChoose, onClose }: Props) {
  const variation = theory.variations[variationIndex]
  const plies = variation.plies
  const mine = sideToColor(theory.side)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => closeRef.current?.focus(), [theory.id])

  const forks = plies.map((_, i) => forkOptions(theory, plies, i))
  const nextFork = forks[cursor]?.length > 1 ? forks[cursor] : null

  const atEnd = cursor >= plies.length
  const ended = atEnd && plies[plies.length - 1]?.san.endsWith('#')

  return (
    <motion.section
      className="guide"
      aria-labelledby="guide-title"
      data-testid="guide"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
    >
      <header className="guide__head">
        <div>
          <p className="guide__eyebrow">Guide · {theory.side === 'white' ? 'White' : 'Black'} repertoire</p>
          <h2 id="guide-title">{theory.name}</h2>
          <p className="guide__branch" data-testid="guide-branch">
            {variation.labels.length ? variation.labels.join(' › ') : 'Main line'}
          </p>
        </div>
        <button ref={closeRef} type="button" className="btn btn--ghost" onClick={onClose} data-testid="guide-close">
          ✕ Close
        </button>
      </header>

      <p className="guide__legend">
        <span className="ply ply--mine">Your moves</span>
        <span className="ply ply--theirs">{colorName(mine === 'w' ? 'b' : 'w')}’s replies</span>
        <span className="ply ply--played">Already on your board</span>
      </p>

      <ol className="guide__moves notation" aria-label="Move sequence">
        {plies.map((p, i) => {
          const options = forks[i]
          const number = i % 2 === 0 || i === 0 || options.length > 1 || forks[i - 1]?.length > 1 ? moveNumber(i) : null
          const cls = (color: 'w' | 'b', idx: number) =>
            [
              'ply',
              color === mine ? 'ply--mine' : 'ply--theirs',
              idx < historyLength ? 'ply--played' : '',
              idx === cursor - 1 ? 'is-current' : '',
              idx >= cursor ? 'is-ahead' : '',
            ].join(' ')
          return (
            <li key={i} className="guide__ply">
              {number && <span className="guide__num">{number}</span>}
              {options.length > 1 ? (
                <span
                  className="fork"
                  role="group"
                  aria-label={`${colorName(p.color)} chooses at ${moveNumber(i)}`}
                  data-testid="guide-fork"
                >
                  {options.map((o) => {
                    const chosen = o.ply.uci === p.uci
                    return (
                      <button
                        key={o.ply.uci}
                        type="button"
                        className={`${cls(o.ply.color, i)} fork__opt${chosen ? ' is-chosen' : ''}`}
                        aria-pressed={chosen}
                        data-testid="guide-fork-option"
                        data-san={o.ply.san}
                        onClick={() => onChoose(chosen ? variationIndex : o.variationIndex, i + 1)}
                      >
                        {o.ply.display}
                      </button>
                    )
                  })}
                </span>
              ) : (
                <button
                  type="button"
                  className={cls(p.color, i)}
                  onClick={() => onSeek(i + 1)}
                  aria-current={i === cursor - 1 ? 'step' : undefined}
                >
                  {p.display}
                </button>
              )}
            </li>
          )
        })}
      </ol>

      <p className="guide__status" aria-live="polite" data-testid="guide-status">
        {nextFork
          ? `The line branches here: choose ${colorName(plies[cursor].color)}’s reply above.`
          : ended
            ? 'Checkmate. That’s the whole line.'
            : atEnd
              ? 'End of the recorded line.'
              : cursor < historyLength
                ? 'Replaying moves already on your board.'
                : `Next: ${moveNumber(cursor)} ${plies[cursor].display} (${plies[cursor].color === mine ? 'your move' : 'reply'})`}
      </p>

      <div className="playback" role="toolbar" aria-label="Preview playback">
        <button type="button" className="btn btn--icon" onClick={() => onSeek(historyLength)} aria-label="Back to your position" title="Back to your position">
          ⏮
        </button>
        <button type="button" className="btn btn--icon" onClick={() => onSeek(cursor - 1)} disabled={cursor <= 0} aria-label="Step back" data-testid="guide-back">
          ◀
        </button>
        <span className="playback__pos notation" data-testid="guide-pos">
          {cursor}/{plies.length}
        </span>
        <button type="button" className="btn btn--icon" onClick={() => onSeek(cursor + 1)} disabled={atEnd} aria-label="Step forward" data-testid="guide-forward">
          ▶
        </button>
        <button type="button" className="btn btn--icon" onClick={() => onSeek(plies.length)} disabled={atEnd} aria-label="Jump to end" title="Jump to end">
          ⏭
        </button>
      </div>
    </motion.section>
  )
}
