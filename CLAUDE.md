# Gambit Lab: notes for Claude Code

A Vite + React + TypeScript app. Chess rules come from `chess.js`, the board is `react-chessboard`, and card motion uses `motion`.
Repertoire **data** lives in `repertoire/` as YAML and is separate from the UI code in `src/`.

## Commands
- `npm run dev`: start the app
- `npm run validate`: replay every theory from the start position and report bad moves
- `npm test`: Vitest unit tests (compiler, matching, arrows)
- `npm run e2e`: Playwright acceptance tests (runs `vite --mode e2e` with a fixture repertoire)
- `npm run build`: type-check and build

## In-app editor
`npm run dev` → **✎ Edit lines** records moves played on the board as a tree and saves `repertoire/<side>/<slug>.yaml` through a dev-only endpoint (`scripts/saveRepertoirePlugin.ts`, `POST /__gambitlab/save`). Tree ⇄ YAML lives in `src/logic/editorTree.ts`. A child with no `label` continues its parent's line; a labeled child is a branch. `tests/editorTree.test.ts` round-trips every repertoire file through the editor.
On the published site (and in the e2e build) Save stores the YAML in localStorage instead (`src/data/localTheories.ts`). App merges those into the repertoire, and a saved theory with a repo theory's id replaces it on that device.

## "Add this trap"
When the user pastes a named line (with or without "if Black plays X…" branches):

1. Create `repertoire/<side>/<kebab-name>.yaml`. `<side>` is the color the user plays in this line (the side that sets the trap). The file name becomes the theory id.
2. Fill in the format below. Put the shared moves in `moves`. Turn each "if … plays X" into an item under `branches`.
3. Run `npm run validate`. Fix any error, or report it to the user if the source line is wrong. Do not guess at moves. Errors look like
   `ERROR: Scotch Gambit › If Black captures with the pawn › 13. Rf4+ (ply 25): illegal in this position`.
4. Run `npm test`, then commit: `Add <Name> to the <side> repertoire`.

No UI changes are needed. The app picks up every YAML file under `repertoire/` automatically.

## Theory format
```yaml
name: Scotch Gambit          # shown on the card
short: Scotch                # arrow label when this is the only theory behind an arrow
side: white                  # white | black: whose repertoire this is
kind: gambit                 # gambit | trap | opening
description: One or two sentences for the card.
moves: |
  1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Bc4 Nf6 5. O-O! Nxe4
  6. Nc3 dxc3 7. Bxf7+ Kxf7 8. Qd5+ Ke8 9. Re1 Be7
  10. Rxe4 h6 11. Bxh6
branches:
  - label: If Black captures with the rook
    moves: 11... Rxh6 12. Qg8#
  - label: If Black captures with the pawn
    moves: 11... gxh6 12. Qh5+ Kf8 13. Rf4+ Kg8 14. Qf7#
```

Rules:
- Use ordinary SAN. Move numbers are optional inside a line, but they are checked when present.
- Annotations `! ? !! ?? !? ?!` are display-only. `O-O!` matches as `O-O`.
- `+` and `#` are checked. A `#` that is not mate is an error.
- **Every branch must start with a move number**: `11...` for a Black move, `12.` for a White move. That number is the ply where it forks. It may fork at the end of its parent line, or anywhere inside it.
- A line followed by a branch that starts exactly where it ends is not a variation on its own. Reaching 11.Bxh6 above does not count as "complete".
- Branches can nest (`branches:` inside a branch).

## Adding a continuation to an existing entry
Open the theory's YAML and add another item under the right `branches` list. Its `moves` start with the move number of the fork. Example: Black also tries `11... Nb4` after 11.Bxh6.
```yaml
  - label: If Black ignores the bishop
    moves: 11... Nb4 12. ...
```
To fork earlier, for example a different Black 5th move, add a branch to the top-level `branches` that starts with `5...`.

## Layout
- `src/data/compile.ts`: YAML → `Theory` (variations replayed through chess.js) and validation messages
- `src/logic/match.ts`: prefix matching, completion, arrow grouping, fork options (pure functions, unit-tested)
- `src/state/store.ts`: reducer. Exploration `history` and `preview` are separate, so closing the guide restores everything.
- `src/components/`: Board (+ ArrowOverlay), TheoryList, Guide, Header, Logo, MoveStrip, Editor
- `src/index.css`: both themes as CSS variables keyed by `<html data-mode="white|black">`
