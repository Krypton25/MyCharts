// Lines of the icons drawn both by React (components/Icons.tsx) and by the edit bar of the drawings, which is plain DOM
// (lib/drawingEditBar.ts). Never characters: padlocks, bells and gears are emojis of another size and colour on each system.
export const ICON_PATHS = {
  trash: [
    'M4 6.5h16',
    'M9 6.5V4.5h6v2',
    'M6 6.5l1 13a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4l1-13',
    'M10 10.5v6.5M14 10.5v6.5'
  ],
  lock: ['M5.5 11h13v9.5h-13Z', 'M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11'],
  unlock: ['M5.5 11h13v9.5h-13Z', 'M8.5 11V6.5a3.5 3.5 0 0 1 6.8-1.2'],
  bell: ['M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15Z', 'M10 20.5a2.2 2.2 0 0 0 4 0'],
  bellOff: [
    'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15Z',
    'M10 20.5a2.2 2.2 0 0 0 4 0',
    'M4 3.5l16.5 17'
  ],
  refresh: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9', 'M19.5 4v5h-5'],
  copy: ['M8.5 8.5h11v11h-11Z', 'M15.5 8.5v-4h-11v11h4'],
  gear: [
    'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    'M12 2.5l1.6 2.3 2.7-.8.5 2.8 2.7.9-.9 2.7 2.1 1.9-2.1 1.9.9 2.7-2.7.9-.5 2.8-2.7-.8L12 21.5l-1.6-2.3-2.7.8-.5-2.8-2.7-.9.9-2.7L3.3 12l2.1-1.9-.9-2.7 2.7-.9.5-2.8 2.7.8Z'
  ]
} as const
export type IconName = keyof typeof ICON_PATHS
