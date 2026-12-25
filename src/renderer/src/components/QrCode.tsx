import { useMemo } from 'react'
import QRCode from 'qrcode'

// A QR code drawn as an SVG of dark squares on white (always black on white, whatever the theme: phone cameras
// read that best), with the 4-module quiet zone the readers need.
function QrCode({ text, size = 200 }: { text: string; size?: number }): React.JSX.Element {
  const { n, path } = useMemo(() => {
    const m = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules
    const q = 4
    const cells: string[] = []
    for (let y = 0; y < m.size; y++)
      for (let x = 0; x < m.size; x++) if (m.get(y, x)) cells.push(`M${x + q} ${y + q}h1v1h-1z`)
    return { n: m.size + 2 * q, path: cells.join('') }
  }, [text])
  return (
    <svg
      className="qr-code"
      width={size}
      height={size}
      viewBox={`0 0 ${n} ${n}`}
      shapeRendering="crispEdges"
      role="img"
    >
      <rect width={n} height={n} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  )
}

export default QrCode
