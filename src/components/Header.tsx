import type { Side } from '../data/types'
import { Logo } from './Logo'

interface Props {
  mode: Side
  canUndo: boolean
  canRedo: boolean
  canReset: boolean
  locked: boolean
  onMode: (m: Side) => void
  onUndo: () => void
  onRedo: () => void
  onReset: () => void
  editing: boolean
  onEdit: (editing: boolean) => void
}

export function Header({ mode, canUndo, canRedo, canReset, locked, onMode, onUndo, onRedo, onReset, editing, onEdit }: Props) {
  return (
    <header className="topbar">
      <a className="brand" href="./" aria-label="Gambit Lab home">
        <Logo />
        <span className="brand__word">
          Gambit<span className="brand__lab">Lab</span>
        </span>
      </a>
      <p className="brand__tag">
        {editing ? 'Editor · record lines on the board' : mode === 'white' ? 'Morning study · playing White' : 'Midnight study · playing Black'}
      </p>
      {editing ? (
        <div className="topbar__controls">
          <button type="button" className="btn btn--primary" onClick={() => onEdit(false)} data-testid="editor-done">
            ✓ Back to study
          </button>
        </div>
      ) : (
      <div className="topbar__controls">
        <div className="segmented" role="group" aria-label="Repertoire side">
          {(['white', 'black'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={mode === s}
              data-testid={`mode-${s}`}
              onClick={() => onMode(s)}
            >
              <span aria-hidden="true">{s === 'white' ? '♔' : '♚'}</span> {s === 'white' ? 'White' : 'Black'}
            </button>
          ))}
        </div>
        <button type="button" className="btn" onClick={onUndo} disabled={!canUndo || locked} data-testid="undo" title="Undo (←)">
          ↶ Undo
        </button>
        <button type="button" className="btn" onClick={onRedo} disabled={!canRedo || locked} data-testid="redo" title="Redo (→)">
          Redo ↷
        </button>
        <button type="button" className="btn" onClick={onReset} disabled={!canReset} data-testid="reset">
          ⟲ Reset
        </button>
        <button type="button" className="btn" onClick={() => onEdit(true)} data-testid="editor-open-button" title="Record new lines by playing them">
          ✎ Edit lines
        </button>
      </div>
      )}
    </header>
  )
}
