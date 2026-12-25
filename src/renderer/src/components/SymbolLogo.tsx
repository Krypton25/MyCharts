import { memo, useEffect, useRef, useState } from 'react'
import { isCoinLogo } from '../../../shared/logos'
import { isBadge } from '../lib/symbolBadge'
import { useSymbolLogo } from '../lib/symbolLogos'

// The picture itself, on a light backdrop (many logos are dark): a disc for a coin, a tile for a company.
// A drawn badge has its own shape and colours.
export function LogoImage({ src }: { src: string }): React.JSX.Element {
  return (
    <img
      className={'sym-logo' + (isBadge(src) ? ' badge' : isCoinLogo(src) ? ' coin' : '')}
      src={src}
      alt=""
      draggable={false}
    />
  )
}

// Logo of a symbol before its ticker. Nothing while it is looked for, a drawn badge when it has none.
function SymbolLogo({
  providerId,
  symbol
}: {
  providerId: string
  symbol: string
}): React.JSX.Element | null {
  const src = useSymbolLogo(providerId, symbol)
  return src ? <LogoImage src={src} /> : null
}

// The same in a list: the room is always kept, so the tickers stay aligned, and the logo is only asked once its row
// has been on screen (a ready-made list holds hundreds of tickers, the free source must not get them all).
export const ListLogo = memo(function ListLogo({
  providerId,
  symbol
}: {
  providerId: string
  symbol: string
}): React.JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  const [seen, setSeen] = useState(false)
  const src = useSymbolLogo(providerId, symbol, seen)
  useEffect(() => {
    if (seen || !ref.current) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setSeen(true)
    })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [seen])
  return (
    <span className="sym-logo-slot" ref={ref}>
      {src && <LogoImage src={src} />}
    </span>
  )
})

export default memo(SymbolLogo)
