import { Chess, type Square } from 'chess.js'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Chessboard, type PieceDropHandlerArgs, type SquareHandlerArgs } from 'react-chessboard'
import type { Side } from '../data/types'
import { ArrowOverlay, type BoardArrow } from './ArrowOverlay'

export interface BoardMove {
  from: string
  to: string
  promotion?: string
}

interface Props {
  fen: string
  orientation: Side
  /** False in preview: the board only shows the guide's position. */
  interactive: boolean
  lastMove?: { from: string; to: string }
  arrows: BoardArrow[]
  starredUci: string | null
  onArrowTap: (uci: string) => void
  onMove: (move: BoardMove) => void
}

const PROMOTIONS = ['q', 'r', 'b', 'n'] as const
const PROMO_GLYPH: Record<string, [string, string]> = {
  q: ['♕', '♛'],
  r: ['♖', '♜'],
  b: ['♗', '♝'],
  n: ['♘', '♞'],
}

export function Board({ fen, orientation, interactive, lastMove, arrows, starredUci, onArrowTap, onMove }: Props) {
  const game = useMemo(() => new Chess(fen), [fen])
  // Selection and promotion belong to the position they were made in, so a new
  // position (move, undo, preview step) drops any half-finished choice.
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null)
  const [pending, setPending] = useState<{ fen: string; from: string; to: string } | null>(null)
  const [dragging, setDragging] = useState(false)
  const selected = selection?.fen === fen ? selection.square : null
  const promotion = pending?.fen === fen ? pending : null
  const setSelected = (square: string | null) => setSelection(square ? { fen, square } : null)
  const setPromotion = (p: { from: string; to: string } | null) => setPending(p ? { fen, ...p } : null)

  useEffect(() => {
    const end = () => setDragging(false)
    window.addEventListener('pointerup', end)
    return () => window.removeEventListener('pointerup', end)
  }, [])

  const targets = useMemo(
    () => (selected ? game.moves({ square: selected as Square, verbose: true }) : []),
    [game, selected],
  )

  const tryMove = (from: string, to: string): boolean => {
    const legal = game.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to)
    if (!legal.length) return false
    if (legal.some((m) => m.promotion)) {
      setPromotion({ from, to })
      return false
    }
    onMove({ from, to })
    setSelected(null)
    return true
  }

  const ownPiece = (pieceType: string | undefined) => !!pieceType && pieceType[0] === game.turn()

  const onSquareClick = ({ piece, square }: SquareHandlerArgs) => {
    if (!interactive) return
    setPromotion(null)
    if (selected && selected !== square && targets.some((m) => m.to === square)) {
      tryMove(selected, square)
      return
    }
    if (ownPiece(piece?.pieceType)) setSelected(selected === square ? null : square)
    else setSelected(null)
  }

  const onPieceDrop = ({ sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
    setDragging(false)
    if (!interactive || !targetSquare || targetSquare === sourceSquare) return false
    return tryMove(sourceSquare, targetSquare)
  }

  const squareStyles: Record<string, CSSProperties> = {}
  if (lastMove) {
    squareStyles[lastMove.from] = { backgroundColor: 'var(--last-move)' }
    squareStyles[lastMove.to] = { backgroundColor: 'var(--last-move)' }
  }
  if (game.inCheck()) {
    const king = game
      .board()
      .flat()
      .find((p) => p && p.type === 'k' && p.color === game.turn())
    if (king) squareStyles[king.square] = { ...squareStyles[king.square], backgroundImage: 'radial-gradient(circle, var(--check) 0%, transparent 72%)' }
  }
  if (selected) {
    squareStyles[selected] = { ...squareStyles[selected], boxShadow: 'inset 0 0 0 4px var(--select)' }
    for (const m of targets) {
      squareStyles[m.to] = {
        ...squareStyles[m.to],
        backgroundImage: m.captured
          ? 'radial-gradient(circle, transparent 58%, var(--dot) 60%, var(--dot) 70%, transparent 72%)'
          : 'radial-gradient(circle, var(--dot) 18%, transparent 20%)',
      }
    }
  }

  const occupied = useMemo(
    () => new Set(game.board().flat().flatMap((p) => (p ? [p.square] : []))),
    [game],
  )

  const promoColor = game.turn() === 'w' ? 0 : 1

  return (
    <div className="board-frame" data-testid="board" data-fen={fen}>
      <Chessboard
        options={{
          id: 'gambit',
          position: fen,
          boardOrientation: orientation,
          allowDragging: interactive,
          allowDrawingArrows: false,
          showAnimations: true,
          animationDurationInMs: 180,
          canDragPiece: ({ piece }) => interactive && ownPiece(piece.pieceType),
          onPieceDrag: ({ square }) => {
            setDragging(true)
            if (square) setSelected(square)
          },
          onPieceDragCancel: () => setDragging(false),
          onPieceDrop,
          onSquareClick,
          squareStyles,
          boardStyle: { borderRadius: 'var(--board-radius)', overflow: 'hidden' },
          lightSquareStyle: { backgroundColor: 'var(--sq-light)' },
          darkSquareStyle: { backgroundColor: 'var(--sq-dark)' },
          lightSquareNotationStyle: { color: 'var(--sq-dark)', fontWeight: 600 },
          darkSquareNotationStyle: { color: 'var(--sq-light)', fontWeight: 600 },
        }}
      />
      <ArrowOverlay
        arrows={arrows}
        orientation={orientation}
        starredUci={starredUci}
        // Labels step aside while a piece is selected or dragged, so a
        // destination click or a drop always reaches the board.
        labelsActive={!selected && !dragging && !promotion}
        occupied={occupied}
        onTap={onArrowTap}
      />
      {promotion && (
        <div className="promotion" role="dialog" aria-label="Choose promotion piece">
          {PROMOTIONS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                onMove({ from: promotion.from, to: promotion.to, promotion: p })
                setPromotion(null)
                setSelected(null)
              }}
              aria-label={`Promote to ${{ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[p]}`}
            >
              {PROMO_GLYPH[p][promoColor]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
