# ♞ Gambit Lab

**A playful chess study desk for the gambits and traps you've learned.** Move both sides of the board. Gambit Lab keeps only the saved lines you can still reach, and arrows show what your next move unlocks.

![Morning Study (White mode)](docs/screenshot-white.png)

<img src="docs/screenshot-black-mobile.png" alt="Midnight Study (Black mode) on a phone" width="280">

## What it does
- **Free exploration.** Click or drag pieces for both players. The rules are enforced and turns alternate.
- **Live filtering.** After every half-move the repertoire narrows to the theories whose recorded move order matches *exactly*, including the opponent's replies. A theory with several branches keeps one card while any branch still matches.
- **Next-move arrows.** On your turn there is one arrow per distinct next move. A single theory's arrow shows its short name; a shared arrow shows how many theories are behind it. Tap the label to star those cards.
- **Undo, redo, reset, off-book.** Undo (← or the button) goes back one half-move and restores cards and arrows. Redo (→) replays undone moves until you play a different move. Leave every line and you get "No matching lines" with an Undo button.
- **Completion.** A card is marked ✓ Complete when you reach its final recorded move. Longer matching lines stay available.
- **Guide.** Click a card to preview the line from your current position: step forward and back, and pick a continuation where the line branches. Closing it restores your board exactly.
- **Two personalities.** *Morning Study* for White, and *Midnight Study* for Black, which also flips the board and loads the Black repertoire.

## Run it
```bash
npm install
npm run dev        # http://localhost:5173
npm run validate   # check every line in repertoire/
npm test           # unit tests
npm run e2e        # acceptance tests (first run: npx playwright install chromium)
```

## Adding a trap
**Easiest way:** click **✎ Edit lines** and play the moves on the board. To branch, click an earlier move in the list (or step back with ◀) and play something else. Branches get a label like "If Black plays Nf6" that you can rename. To extend an existing theory, pick it from **Open** first.

- On the published site, **Save** keeps the line in your browser, and it shows up in study mode right away. **⬇ Download .yaml** gives you the file to commit to `repertoire/<side>/` so everyone gets it.
- Under `npm run dev`, **Save to repertoire** writes the file into `repertoire/` directly.

Every theory is one YAML file under `repertoire/white` or `repertoire/black`. See [CLAUDE.md](CLAUDE.md) for the format. Each variation is replayed from the starting position, and illegal or ambiguous moves are reported by theory › variation › move.

Starting collection:

| Side | Theory | Shows |
|---|---|---|
| White | Scotch Gambit | two Black captures on h6, both ending in mate |
| White | Fried Liver Attack | the f7 knight sacrifice plus Black's main alternatives (8 lines) |
| White | Vienna Gambit | e5 kicks the knight; Qe7 pin runs into a c7 fork and discovered check (3 lines) |
| White | Légal's Mate | queen "blunder" with two Black replies, plus the 4...Nc6 5.h3 Bh5 Philidor version (4 lines) |
| White | Scotch 4.Ng5 Sacrifice | Nxf7 and a king hunt across the board to mate on b5 (2 lines) |
| White | Scandinavian Légal Trap | Bc4 vs the g4 pin: Bxf7+ and Ng5+ wins the bishop, or Ne5 and Bxf7# if Black takes the queen (4 lines) |
| Black | Blackburne Shilling Gambit | two White 4th moves |
| Black | Lasker Trap | underpromotion to a knight, two king moves |
| Black | Fritz Trap | anti-Fried Liver: 5...Nd4, and if White grabs f7 and h8, ...Nf3# |

## Stack
Vite · React · TypeScript · [chess.js](https://github.com/jhlywa/chess.js) · [react-chessboard](https://github.com/Clariity/react-chessboard) · [Motion](https://motion.dev) · Vitest · Playwright
