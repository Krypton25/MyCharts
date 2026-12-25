// Who asked for a long job (scan, optimization), which only its owner can stop: the window by its id, every browser as
// "remote" (one user)
export const scanOwner = (sender: { id?: number }): string =>
  typeof sender.id === 'number' ? `window:${sender.id}` : 'remote'
