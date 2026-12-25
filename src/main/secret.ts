import { safeStorage } from 'electron'

// API keys and the token of the server, encrypted by the system (DPAPI on Windows, Keychain on macOS, the keyring on
// Linux), or written as they are when it offers nothing. Asking may open a window of the system: only when needed.

export const encrypt = (value: string): string =>
  safeStorage.isEncryptionAvailable()
    ? 'enc:' + safeStorage.encryptString(value).toString('base64')
    : 'raw:' + value

// null: the system refuses (another user, a locked keyring), or the text is not one of ours
export function decrypt(stored: string): string | null {
  try {
    if (stored.startsWith('enc:'))
      return safeStorage.decryptString(Buffer.from(stored.slice(4), 'base64'))
    if (stored.startsWith('raw:')) return stored.slice(4)
  } catch (e) {
    console.error('[secret] cannot decrypt:', e)
  }
  return null
}
