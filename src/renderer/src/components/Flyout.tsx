import { useRef } from 'react'
import { useKeepInView } from '../lib/useKeepInView'

// A floating box (menu, sub-menu, pop-up) that is kept inside the window whatever its CSS placement.
// Use it instead of a bare <div> for anything that opens over the app.
function Flyout({
  className,
  children
}: {
  className: string
  children: React.ReactNode
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  useKeepInView(ref)
  return (
    <div className={className} ref={ref}>
      {children}
    </div>
  )
}

export default Flyout
