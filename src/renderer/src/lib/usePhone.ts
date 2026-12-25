import { useEffect, useSyncExternalStore } from 'react'

// The web client on a phone: a small screen driven by touch, held either way. The desktop window never matches (window.api.remote is
// false there), so the phone layout cannot change it.
// Upright, a phone is narrow. Held sideways it is as wide as a tablet, but its short side stays short: the screen's, not
// the page's, which a keyboard makes lower on a tablet too.
const PHONE_SHORT_SIDE = 500
const narrow = window.matchMedia('(max-width: 600px)')
const touch = window.matchMedia('(pointer: coarse)')

// A browser driven by touch, phone or tablet: no hover, handles wide enough for a finger
export const isTouchClient = (): boolean => window.api.remote && touch.matches

const isPhone = (): boolean =>
  window.api.remote &&
  touch.matches &&
  (narrow.matches || Math.min(window.screen.width, window.screen.height) <= PHONE_SHORT_SIDE)

const subscribe = (onChange: () => void): (() => void) => {
  const queries = [narrow, touch]
  queries.forEach((q) => q.addEventListener('change', onChange))
  return () => queries.forEach((q) => q.removeEventListener('change', onChange))
}

// True while the phone layout applies; also puts the `phone` class on <html> for the CSS (css/phone.css)
export function usePhone(): boolean {
  const phone = useSyncExternalStore(subscribe, isPhone)
  useEffect(() => {
    document.documentElement.classList.toggle('phone', phone)
  }, [phone])
  return phone
}
