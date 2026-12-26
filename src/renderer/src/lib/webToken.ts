// The server's token, kept by the browser for one address of the PC (lib/webApi.ts)
const TOKEN_KEY = 'mycharts.token'

export const keptToken = (): string | null => localStorage.getItem(TOKEN_KEY)
export const keepToken = (token: string): void => localStorage.setItem(TOKEN_KEY, token)

// Another address of the same PC, the token with it: after the # it is sent to no server and written in no log
export const withToken = (address: string): string => `${address}/#token=${keptToken() ?? ''}`
