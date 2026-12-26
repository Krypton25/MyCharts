// Service worker of the web client: shows the alerts sent by the PC when the page is closed or hidden
// (main/push/push.ts). It keeps no copy of the app and answers no request.
/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript, served as is */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

const pages = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })

const show = async (event) => {
  let message
  try {
    message = event.data.json()
  } catch {
    message = { title: 'MyCharts', body: 'An alert fired', tag: 'alert' }
  }
  // on screen, the page already shows its banner and plays its sound
  const seen = (await pages()).some((page) => page.visibilityState === 'visible')
  if (seen && !message.test) return
  await self.registration.showNotification(message.title, {
    body: message.body,
    tag: message.tag,
    silent: message.silent === true,
    icon: '/icon-192.png',
    data: message.open ?? null
  })
}
self.addEventListener('push', (event) => event.waitUntil(show(event)))

const open = async (symbol) => {
  const page = (await pages())[0]
  if (page) {
    if (symbol) page.postMessage({ type: 'open', ...symbol })
    return page.focus()
  }
  const query = symbol
    ? `?${new URLSearchParams({ open: `${symbol.providerId}|${symbol.symbol}` })}`
    : ''
  return self.clients.openWindow(`/${query}`)
}
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(open(event.notification.data))
})
