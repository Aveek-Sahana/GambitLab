/** "2." for White's ply, "2…" for Black's. `index` is the 0-based ply index. */
export const moveNumber = (index: number) => `${Math.floor(index / 2) + 1}${index % 2 === 0 ? '.' : '…'}`

export const colorName = (c: 'w' | 'b') => (c === 'w' ? 'White' : 'Black')
