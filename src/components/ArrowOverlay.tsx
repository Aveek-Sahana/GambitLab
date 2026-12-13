import { useEffect, useRef, useState } from 'react'
import type { Side } from '../data/types'
import { SQ, labelPoint, squareCenter } from '../logic/boardGeometry'

export interface BoardArrow {
  uci: string
  from: string
  to: string
  color: string
  /** Pill text; omit for an unlabeled arrow (preview). */
  label?: string
  /** Screen-reader description of what the arrow stands for. */
  description?: string
  /** Faded alternative (e.g. the branch not chosen in a preview). */
  ghost?: boolean
}

interface Props {
  arrows: BoardArrow[]
  orientation: Side
  starredUci: string | null
  labelsActive: boolean
  /** Squares holding a piece; labels avoid them so pieces stay easy to grab. */
  occupied: Set<string>
  onTap: (uci: string) => void
}

function arrowPolygon([sx, sy]: [number, number], [ex, ey]: [number, number]): string {
  const len = Math.hypot(ex - sx, ey - sy)
  const dx = (ex - sx) / len
  const dy = (ey - sy) / len
  const nx = -dy
  const ny = dx
  const tipX = ex - dx * 10
  const tipY = ey - dy * 10
  const headLen = 38
  const shaft = 15
  const head = 42
  const bx = tipX - dx * headLen
  const by = tipY - dy * headLen
  const startX = sx + dx * 18
  const startY = sy + dy * 18
  const pts: [number, number][] = [
    [startX + (nx * shaft) / 2, startY + (ny * shaft) / 2],
    [bx + (nx * shaft) / 2, by + (ny * shaft) / 2],
    [bx + (nx * head) / 2, by + (ny * head) / 2],
    [tipX, tipY],
    [bx - (nx * head) / 2, by - (ny * head) / 2],
    [bx - (nx * shaft) / 2, by - (ny * shaft) / 2],
    [startX - (nx * shaft) / 2, startY - (ny * shaft) / 2],
  ]
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

/** Rough tap-area size of a label in CSS px (pill + invisible hit margin). */
function labelSizePx(text: string, coarse: boolean): [number, number] {
  const pill = Math.max(30, text.length * 9.5 + 24)
  return coarse ? [pill + 16, 50] : [pill + 8, 42]
}

export function ArrowOverlay({ arrows, orientation, starredUci, labelsActive, occupied, onTap }: Props) {
  const layerRef = useRef<HTMLDivElement>(null)
  const [boardPx, setBoardPx] = useState(560)
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

  useEffect(() => {
    const el = layerRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setBoardPx(entry.contentRect.width || 560))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const unitsPerPx = (8 * SQ) / boardPx

  return (
    <div className="arrow-layer" data-labels-active={labelsActive} ref={layerRef}>
      <svg viewBox={`0 0 ${8 * SQ} ${8 * SQ}`} aria-hidden="true">
        {arrows.map((a) => {
          const s = squareCenter(a.from, orientation)
          const e = squareCenter(a.to, orientation)
          const state = starredUci ? (starredUci === a.uci ? 'starred' : 'dimmed') : a.ghost ? 'ghost' : 'normal'
          return (
            <polygon
              key={`${a.uci}-${orientation}`}
              className={`arrow arrow--${state}`}
              data-testid="arrow"
              data-uci={a.uci}
              points={arrowPolygon(s, e)}
              style={{ fill: a.color, transformOrigin: `${s[0]}px ${s[1]}px` }}
            />
          )
        })}
      </svg>
      {arrows
        .filter((a) => a.label)
        .map((a) => {
          const [wPx, hPx] = labelSizePx((starredUci === a.uci ? '★ ' : '') + a.label, !!coarse)
          const [x, y] = labelPoint(a.from, a.to, orientation, occupied, wPx * unitsPerPx, hPx * unitsPerPx)
          const starred = starredUci === a.uci
          return (
            <button
              key={`${a.uci}-label`}
              type="button"
              className={`arrow-label${starred ? ' is-starred' : ''}${starredUci && !starred ? ' is-dimmed' : ''}`}
              data-testid="arrow-label"
              data-uci={a.uci}
              aria-pressed={starred}
              aria-label={`${a.from} to ${a.to}: ${a.description ?? a.label}. ${starred ? 'Unstar' : 'Star'} matching cards`}
              style={{ left: `${(x / (8 * SQ)) * 100}%`, top: `${(y / (8 * SQ)) * 100}%`, ['--arrow-color' as string]: a.color }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                onTap(a.uci)
              }}
            >
              {starred && <span aria-hidden="true">★ </span>}
              {a.label}
            </button>
          )
        })}
    </div>
  )
}
