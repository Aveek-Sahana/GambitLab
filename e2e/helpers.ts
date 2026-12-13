import { expect, type Page } from '@playwright/test'

export const SCOTCH_TO_FORK =
  'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f1c4 g8f6 e1g1 f6e4 b1c3 d4c3 c4f7 e8f7 d1d5 f7e8 f1e1 f8e7 e1e4 h7h6 c1h6'

export const square = (page: Page, sq: string) => page.locator(`[data-square="${sq}"]`)

/**
 * Plays moves like "e2e4 e7e5" by clicking origin then destination.
 * Retries the click pair if it lands while pieces are still sliding from the
 * previous move (a click mid-animation can miss the piece).
 */
export async function play(page: Page, ucis: string) {
  const board = page.getByTestId('board')
  for (const uci of ucis.split(/\s+/).filter(Boolean)) {
    const before = await board.getAttribute('data-fen')
    await expect(async () => {
      if ((await board.getAttribute('data-fen')) === before) {
        await square(page, uci.slice(0, 2)).click()
        await square(page, uci.slice(2, 4)).click()
      }
      await expect(board).not.toHaveAttribute('data-fen', before!, { timeout: 500 })
    }).toPass({ timeout: 5000 })
  }
}

export const card = (page: Page, id: string) => page.locator(`[data-testid="theory-card"][data-theory-id="${id}"]`)
export const cards = (page: Page) => page.getByTestId('theory-card')
export const arrowLabel = (page: Page, uci: string) => page.locator(`[data-testid="arrow-label"][data-uci="${uci}"]`)
export const arrow = (page: Page, uci: string) => page.locator(`[data-testid="arrow"][data-uci="${uci}"]`)
export const pieceOn = (page: Page, sq: string) => square(page, sq).locator('[data-piece]')
