import { expect, test } from '@playwright/test'
import { SCOTCH_TO_FORK, arrow, arrowLabel, card, cards, pieceOn, play } from './helpers'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(cards(page).first()).toBeVisible()
})

test('1. a wrong reply removes the Scotch Gambit; undo + 1...e5 brings it back with Nf3 next', async ({ page }) => {
  await play(page, 'e2e4 d7d5')
  await expect(card(page, 'scotch-gambit')).toHaveCount(0)
  await expect(page.getByTestId('no-matches')).toBeVisible()

  await page.getByTestId('undo').click()
  await play(page, 'e7e5')
  const scotch = card(page, 'scotch-gambit')
  await expect(scotch).toBeVisible()
  await expect(scotch.locator('[data-san]')).toHaveAttribute('data-san', 'Nf3')
})

test('2. two Nf3 entries share one g1-f3 arrow labelled 2; tapping stars both and moves nothing', async ({ page }) => {
  await play(page, 'e2e4 e7e5')
  await expect(page.getByTestId('arrow')).toHaveCount(1)
  const label = arrowLabel(page, 'g1f3')
  await expect(label).toHaveText('2')

  await label.click()
  await expect(card(page, 'scotch-gambit')).toHaveAttribute('data-starred', 'true')
  await expect(card(page, 'test-nf3-entry')).toHaveAttribute('data-starred', 'true')
  await expect(pieceOn(page, 'g1')).toHaveCount(1)
  await expect(pieceOn(page, 'f3')).toHaveCount(0)
  await expect(cards(page)).toHaveCount(2)
})

test('3. the Scotch fork: one card, guide offers both captures, both lines play to mate', async ({ page }) => {
  await play(page, SCOTCH_TO_FORK)
  await expect(cards(page)).toHaveCount(1)
  await expect(card(page, 'scotch-gambit')).toBeVisible()

  // The guide offers both captures.
  await card(page, 'scotch-gambit').click()
  await expect(page.getByTestId('guide-fork-option')).toHaveText(['Rxh6', 'gxh6'])
  await page.getByTestId('guide-close').click()

  // Rook capture -> Qd5-g8.
  await play(page, 'h8h6')
  await expect(arrow(page, 'd5g8')).toHaveCount(1)
  await page.getByTestId('undo').click()

  // Pawn capture -> Qd5-h5.
  await play(page, 'g7h6')
  await expect(arrow(page, 'd5h5')).toHaveCount(1)
  await play(page, 'd5h5 e8f8 e4f4 f8g8 h5f7')
  await expect(page.getByTestId('cue')).toContainText('Checkmate')
  await expect(card(page, 'scotch-gambit')).toHaveAttribute('data-complete', 'true')

  // And the rook line to mate as well.
  for (let i = 0; i < 6; i++) await page.getByTestId('undo').click()
  await play(page, 'h8h6 d5g8')
  await expect(page.getByTestId('cue')).toContainText('Checkmate')
  await expect(card(page, 'scotch-gambit')).toHaveAttribute('data-complete', 'true')
})

test('4. an unrecorded reply drops the entry; undo restores it; preview leaves exploration intact', async ({ page }) => {
  await play(page, SCOTCH_TO_FORK)
  await play(page, 'e8f8') // legal but not recorded
  await expect(card(page, 'scotch-gambit')).toHaveCount(0)
  await page.getByTestId('undo').click()
  await expect(card(page, 'scotch-gambit')).toBeVisible()

  const fen = await page.getByTestId('board').getAttribute('data-fen')
  const history = await page.getByTestId('history').textContent()

  for (const branch of ['Rxh6', 'gxh6']) {
    await card(page, 'scotch-gambit').click()
    await page.locator(`[data-testid="guide-fork-option"][data-san="${branch}"]`).click()
    await expect(page.getByTestId('board')).not.toHaveAttribute('data-fen', fen!)
    await page.getByTestId('guide-forward').click()
    await page.getByTestId('guide-close').click()

    await expect(page.getByTestId('board')).toHaveAttribute('data-fen', fen!)
    await expect(page.getByTestId('history')).toHaveText(history!)
    await expect(cards(page)).toHaveCount(1)
    await expect(page.getByTestId('arrow')).toHaveCount(0) // Black to move: no arrows, just the cue
    await expect(page.getByTestId('cue')).toContainText('Play Black’s reply')
  }
})

test('Black mode flips the board, shows all Black entries and asks for White’s first move', async ({ page }) => {
  await page.getByTestId('mode-black').click()
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'black')
  await expect(page.getByTestId('cue')).toContainText('Enter White’s first move')
  await expect(card(page, 'blackburne-shilling-gambit')).toBeVisible()
  await expect(card(page, 'lasker-trap')).toBeVisible()
  await expect(page.getByTestId('arrow')).toHaveCount(0)

  await play(page, 'e2e4')
  await expect(card(page, 'lasker-trap')).toHaveCount(0)
  // 1...e5 leads to both the Shilling Gambit and the Fritz Trap, so its arrow shows a count.
  await expect(arrowLabel(page, 'e7e5')).toHaveText('2')
  await expect(card(page, 'blackburne-shilling-gambit')).toBeVisible()
  await expect(card(page, 'fritz-trap')).toBeVisible()

  // History survives a mode switch and matches are recomputed.
  await page.getByTestId('mode-white').click()
  await expect(page.getByTestId('history')).toContainText('e4')
  await expect(card(page, 'scotch-gambit')).toBeVisible()
})

test('reset returns to the start position', async ({ page }) => {
  await play(page, 'e2e4 e7e5')
  await page.getByTestId('reset').click()
  await expect(pieceOn(page, 'e2')).toHaveCount(1)
  await expect(arrowLabel(page, 'e2e4')).toBeVisible()
})

test('← undoes and → redoes until a new move is played', async ({ page }) => {
  await play(page, 'e2e4 e7e5 g1f3')
  const board = page.getByTestId('board')
  const full = await board.getAttribute('data-fen')

  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('history')).toHaveText(/^1\.\s*e4$/)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(board).toHaveAttribute('data-fen', full!)
  await expect(page.getByTestId('redo')).toBeDisabled()

  // A different move after undoing drops the redo moves.
  await page.getByTestId('undo').click()
  await play(page, 'b1c3')
  await expect(page.getByTestId('redo')).toBeDisabled()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('history')).toContainText('Nc3')
})

test('editor: playing moves records a line, and a different move earlier becomes a labeled branch', async ({ page }) => {
  await page.getByTestId('editor-open-button').click()
  await page.getByTestId('editor-name').fill('Test Line')
  await play(page, 'e2e4 e7e5 g1f3')
  const tree = page.getByTestId('editor-tree')
  await expect(tree).toContainText('e4')
  await expect(tree).toContainText('Nf3')
  // Go back one move and play something else: that is a branch.
  await tree.getByRole('button', { name: /e5/ }).click()
  await play(page, 'f1c4')
  await expect(tree.getByRole('textbox', { name: 'Branch label' })).toHaveValue('If White plays Bc4')
  await page.getByRole('button', { name: 'Show YAML' }).click()
  await expect(page.locator('.editor__yaml')).toContainText('2. Bc4')
  await expect(page.getByTestId('editor-save')).toBeEnabled()
  await page.getByTestId('editor-done').click()
  await expect(cards(page).first()).toBeVisible()
})

test('editor: a line saved in the browser shows up in study mode and survives a reload', async ({ page }) => {
  await page.getByTestId('editor-open-button').click()
  await page.getByTestId('editor-name').fill('My Test Trap')
  await play(page, 'e2e4 e7e5 d1h5')
  await page.getByTestId('editor-save').click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved on this device' })).toBeVisible()
  await page.getByTestId('editor-done').click()
  await play(page, 'e2e4')
  await expect(card(page, 'my-test-trap')).toBeVisible()

  await page.reload()
  await expect(card(page, 'my-test-trap')).toBeVisible()

  // Deleting it from the editor removes it from study mode.
  page.on('dialog', (d) => d.accept())
  await page.getByTestId('editor-open-button').click()
  await page.getByTestId('editor-delete-saved').click()
  await page.getByTestId('editor-done').click()
  await expect(cards(page).first()).toBeVisible()
  await expect(card(page, 'my-test-trap')).toHaveCount(0)
})
