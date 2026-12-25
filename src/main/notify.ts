import { Notification } from 'electron'

// System notification (Windows toast, macOS / Linux notification); the click is reported to the caller
export function showNotification(title: string, body: string, onClick?: () => void): void {
  if (!Notification.isSupported()) return
  const n = new Notification({ title, body, silent: true }) // the app plays its own sound
  if (onClick) n.on('click', onClick)
  n.show()
}
