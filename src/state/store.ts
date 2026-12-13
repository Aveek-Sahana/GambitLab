import type { Side } from '../data/types'
import type { PlayedMove } from '../logic/match'

export interface PreviewState {
  theoryId: string
  /** Index into theory.variations: the line currently being previewed. */
  variationIndex: number
  /** Number of plies of that variation shown on the board. */
  cursor: number
}

export interface State {
  mode: Side
  /** Exploration history: the source of truth. Preview never touches it. */
  history: PlayedMove[]
  /** Arrow whose cards are starred, or null. */
  starredUci: string | null
  preview: PreviewState | null
}

export type Action =
  | { type: 'move'; move: PlayedMove }
  | { type: 'undo' }
  | { type: 'reset' }
  | { type: 'setMode'; mode: Side }
  | { type: 'toggleStar'; uci: string }
  | { type: 'openPreview'; theoryId: string; variationIndex: number }
  | { type: 'previewSeek'; cursor: number; max: number }
  | { type: 'previewChoose'; variationIndex: number; cursor: number }
  | { type: 'closePreview' }

export const initialState: State = { mode: 'white', history: [], starredUci: null, preview: null }

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'move':
      if (state.preview) return state
      return { ...state, history: [...state.history, action.move], starredUci: null }
    case 'undo':
      if (state.preview || !state.history.length) return state
      return { ...state, history: state.history.slice(0, -1), starredUci: null }
    case 'reset':
      return { ...state, history: [], starredUci: null, preview: null }
    case 'setMode':
      return state.mode === action.mode ? state : { ...state, mode: action.mode, starredUci: null, preview: null }
    case 'toggleStar':
      return { ...state, starredUci: state.starredUci === action.uci ? null : action.uci }
    case 'openPreview':
      return {
        ...state,
        starredUci: null,
        preview: { theoryId: action.theoryId, variationIndex: action.variationIndex, cursor: state.history.length },
      }
    case 'previewSeek':
      if (!state.preview) return state
      return {
        ...state,
        preview: { ...state.preview, cursor: Math.max(0, Math.min(action.max, action.cursor)) },
      }
    case 'previewChoose':
      if (!state.preview) return state
      return { ...state, preview: { ...state.preview, variationIndex: action.variationIndex, cursor: action.cursor } }
    case 'closePreview':
      return { ...state, preview: null }
  }
}
