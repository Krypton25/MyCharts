import type { ReactNode } from 'react'
import { ICON_PATHS, type IconName } from '../lib/iconPaths'

// Line icons of the app, drawn as SVG so they look the same on every system: emoji and symbol characters are drawn by
// the fonts of the system, and Android's differ from Windows'. They take the colour of the text (currentColor) and
// a size relative to the font of the button (em), so they fit every place a character was.

function Svg({ children, size = 1.15 }: { children: ReactNode; size?: number }): React.JSX.Element {
  return (
    <svg
      className="ui-icon"
      width={`${size}em`}
      height={`${size}em`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}

type IconProps = { size?: number }

const Lines = ({ of, size }: IconProps & { of: IconName }): React.JSX.Element => (
  <Svg size={size}>
    {ICON_PATHS[of].map((d) => (
      <path key={d} d={d} />
    ))}
  </Svg>
)
export const LockIcon = (p: IconProps): React.JSX.Element => <Lines of="lock" {...p} />
export const UnlockIcon = (p: IconProps): React.JSX.Element => <Lines of="unlock" {...p} />
export const RefreshIcon = (p: IconProps): React.JSX.Element => <Lines of="refresh" {...p} />
export const CopyIcon = (p: IconProps): React.JSX.Element => <Lines of="copy" {...p} />

// Shown / hidden: an open eye, and the same eye struck through
export function EyeIcon({ size }: IconProps): React.JSX.Element {
  return (
    <Svg size={size}>
      <path d="M2 12c2.6-4.6 6-7 10-7s7.4 2.4 10 7c-2.6 4.6-6 7-10 7s-7.4-2.4-10-7Z" />
      <circle cx="12" cy="12" r="3.2" />
    </Svg>
  )
}
export function EyeOffIcon({ size }: IconProps): React.JSX.Element {
  return (
    <Svg size={size}>
      <path d="M6.5 6.8C4.8 8 3.3 9.7 2 12c2.6 4.6 6 7 10 7 2 0 3.8-.6 5.4-1.7" />
      <path d="M9.8 5.3C10.5 5.1 11.2 5 12 5c4 0 7.4 2.4 10 7-.8 1.4-1.7 2.6-2.7 3.6" />
      <path d="M9.9 9.9a3.2 3.2 0 0 0 4.2 4.2" />
      <path d="M3 3l18 18" />
    </Svg>
  )
}
export const TrashIcon = (p: IconProps): React.JSX.Element => <Lines of="trash" {...p} />

// Side panels (panels/registry.ts)
export function BookmarkIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M6.5 3.5h11v17l-5.5-4-5.5 4Z" />
    </Svg>
  )
}
// A list ready to be used: ticked lines
export function ChecklistIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="m3 6 1.6 1.6L7.8 4.4M3 13l1.6 1.6 3.2-3.2M3 20l1.6 1.6 3.2-3.2M12 6h9M12 13h9M12 20h9" />
    </Svg>
  )
}
export const BellIcon = (p: IconProps): React.JSX.Element => <Lines of="bell" {...p} />
export function PenIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M15.5 4.5l4 4L8.5 19.5 4 20.5l1-4.5Z" />
      <path d="M13.5 6.5l4 4" />
    </Svg>
  )
}
export function TreeIcon(): React.JSX.Element {
  return (
    <Svg>
      <rect x="3.5" y="3.5" width="6" height="4.5" rx="1" />
      <rect x="14.5" y="9.5" width="6" height="4.5" rx="1" />
      <rect x="14.5" y="16" width="6" height="4.5" rx="1" />
      <path d="M6.5 8v10.2h8M6.5 11.8h8" />
    </Svg>
  )
}
export function FlameIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.3 3.5-8 .9 1.6 1.8 2.5 2.9 3 .2-2.7 1.3-5 3.1-6.8.3 3.3 4.5 6.1 4.5 11.8 0 3.6-3.1 6.2-7.5 6.2Z" />
      <path d="M12 21c-1.7 0-2.9-1.2-2.9-2.8 0-1.7 1.4-2.6 2.4-4.2.7 1.3 3.4 2.3 3.4 4.3 0 1.6-1.2 2.7-2.9 2.7Z" />
    </Svg>
  )
}
export function ChainIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L11.8 6.5" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.3-1.3" />
    </Svg>
  )
}
export function TargetIcon(): React.JSX.Element {
  return (
    <Svg>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </Svg>
  )
}
export function PineIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M12 2.5l4.5 6h-2.5l4 5.5h-2.5l4 5.5H4.5l4-5.5H6l4-5.5H7.5Z" />
      <path d="M12 19.5V22" />
    </Svg>
  )
}
export function CalendarIcon(): React.JSX.Element {
  return (
    <Svg>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
      <path d="M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 16.8h2M11 16.8h2" />
    </Svg>
  )
}
export function DollarIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M12 2.5v19" />
      <path d="M16.5 6.5c-.8-1.2-2.4-2-4.5-2-2.7 0-4.5 1.4-4.5 3.3 0 4.6 9.3 2.3 9.3 7.7 0 2-2 3.5-4.8 3.5-2.3 0-4-.9-4.9-2.3" />
    </Svg>
  )
}
export const GearIcon = (p: IconProps): React.JSX.Element => <Lines of="gear" {...p} />
export function BitcoinIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M7.5 5h6a3 3 0 0 1 0 6.3h-6Zm0 6.3h7a3.2 3.2 0 0 1 0 6.4h-7Z" />
      <path d="M7.5 5v12.7M9.5 3v2M13 3v2M9.5 17.7v2M13 17.7v2M5.5 5h2M5.5 17.7h2" />
    </Svg>
  )
}
export function CameraIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M3.5 8.5a2 2 0 0 1 2-2h2.3l1.4-2h5.6l1.4 2h2.3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" />
      <circle cx="12" cy="13" r="3.6" />
    </Svg>
  )
}
// Templates: a stack of saved sheets
export function TemplatesIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M12 3.5 3.5 8l8.5 4.5L20.5 8Z" />
      <path d="M3.5 12.2 12 16.7l8.5-4.5M3.5 16.2l8.5 4.5 8.5-4.5" />
    </Svg>
  )
}
// Multi-timeframe table: one row per timeframe, a signal dot in each
export function MtfIcon(): React.JSX.Element {
  return (
    <Svg>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M3.5 9.2h17M3.5 14.8h17M10 3.5v17" />
      <circle cx="15.2" cy="6.35" r="1" />
      <circle cx="15.2" cy="12" r="1" />
      <circle cx="15.2" cy="17.65" r="1" />
    </Svg>
  )
}
// X-A-B-C-D zigzag with its two triangles (Patterns backtest panel)
export function HarmonicsIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M3 18 7.5 5 11 13 16 7 21 19" />
      <path d="M3 18 11 13M11 13 21 19" opacity="0.55" />
    </Svg>
  )
}
export function TrendIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M3.5 3.5v17h17" />
      <path d="M6.5 16l4-5 3 3 6-7.5" />
      <path d="M16 6.5h3.5V10" />
    </Svg>
  )
}

// Auto drawings: a zigzag of swings with a small spark (found by the app)
export function AutoDrawIcon({ size }: IconProps): React.JSX.Element {
  return (
    <Svg size={size}>
      <path d="M2 18l5-7 4 4 6-9" />
      <path d="M17 6h-3M17 6v3" />
      <path d="M19.5 14.5v5M17 17h5" strokeWidth="1.6" />
    </Svg>
  )
}

// AI agent: a small robot head
export function AgentIcon(): React.JSX.Element {
  return (
    <Svg>
      <rect x="4" y="7.5" width="16" height="12" rx="3" />
      <path d="M12 7.5V4M10 3.5h4M2 12.5v3M22 12.5v3M9.5 16h5" />
      <circle cx="9" cy="12.5" r="1" />
      <circle cx="15" cy="12.5" r="1" />
    </Svg>
  )
}
// The four years of the bitcoin cycle: a peak, a trough, a slow climb, a rocket
export function PeakIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M4 17l8-10 8 10" />
    </Svg>
  )
}
export function TroughIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M4 7l8 10 8-10" />
    </Svg>
  )
}
export function ClimbIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M3 18l6-6 4 4 8-9M15 7h6v6" />
    </Svg>
  )
}
export function RocketIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M9 15c0-6 4-11 11-12 0 7-5 11-11 12ZM9 15l-3-3 3-4h3M9 15l3 3 4-3v-3M6.5 16.5C5 17 4 20 4 20s3-1 3.5-2.5" />
      <circle cx="14.5" cy="9" r="1.3" />
    </Svg>
  )
}

// Open book (Trading Education panel)
export function BookIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M12 6.5C10 5 7 4.5 3 4.5v13.5c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2Z" />
      <path d="M12 6.5V20" />
    </Svg>
  )
}
export function BackIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M19.5 12h-15M11 5.5 4.5 12l6.5 6.5" />
    </Svg>
  )
}
// Symbol calculator
export function CalcIcon(): React.JSX.Element {
  return (
    <Svg>
      <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
      <rect x="8" y="5.5" width="8" height="4" rx="0.8" />
      <path d="M8.5 13.5h1M14.5 13.5h1M8.5 17.5h1M14.5 17.5h1" strokeWidth="2.4" />
    </Svg>
  )
}
// Main: Online (a globe) / Offline (the same globe struck through)
export function GlobeIcon({ off = false }: { off?: boolean }): React.JSX.Element {
  return (
    <Svg>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c-5 5-5 12 0 17M12 3.5c5 5 5 12 0 17" strokeWidth="1.5" />
      {off && <path d="M3.5 3.5l17 17" strokeWidth="2.4" />}
    </Svg>
  )
}
// Local server: two units of a rack
export function ServerIcon(): React.JSX.Element {
  return (
    <Svg>
      <rect x="3.5" y="4" width="17" height="7" rx="1.8" />
      <rect x="3.5" y="13" width="17" height="7" rx="1.8" />
      <path d="M7.3 7.5h.01M7.3 16.5h.01" strokeWidth="2.4" />
      <path d="M11 7.5h5.5M11 16.5h5.5" strokeWidth="1.5" />
    </Svg>
  )
}
// More tools (⋯)
export function MoreIcon(): React.JSX.Element {
  return (
    <Svg>
      <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.4" />
    </Svg>
  )
}

// The code of a script: < >
export function CodeIcon({ width = 12 }: { width?: number }): React.JSX.Element {
  return (
    <svg
      width={width}
      height={(width * 8) / 9}
      viewBox="0 0 9 8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 1.5 0.8 4 3 6.5M6 1.5 8.2 4 6 6.5" />
    </svg>
  )
}

// The chart takes the whole height: a frame with an arrow up and one down
export function EnlargeHeightIcon(): React.JSX.Element {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1 .8h10M1 11.2h10M6 2.8v6.4M4.2 4.4 6 2.6l1.8 1.8M4.2 7.6 6 9.4l1.8-1.8" />
    </svg>
  )
}
