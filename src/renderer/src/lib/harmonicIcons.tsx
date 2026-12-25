import type { ReactNode } from 'react'

// Toolbar icons of the harmonic patterns: the animal the pattern is named after; Gartley is its own XABCD shape
export const svg = (children: ReactNode): ReactNode => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    {children}
  </svg>
)

export const HARMONIC_ICONS = {
  // auto-detect: an X-A-B-C-D with a question mark
  harmAuto: svg(
    <>
      <polyline points="1,17 4.5,6 8,13 11.5,8.5 15,17" />
      <path
        d="M13.5 3.2 Q13.5 1.2 15.7 1.2 Q18 1.2 18 3.2 Q18 4.6 16 5.2 L16 7"
        strokeWidth="1.1"
      />
      <circle cx="16" cy="9.3" r="0.6" fill="currentColor" />
    </>
  ),
  harmGartley: svg(
    <>
      <polyline points="1.5,16 5.5,3.5 9,11 13,5.5 18.5,16" />
      <path
        d="M1.5 16 L9 11 M9 11 L18.5 16 M5.5 3.5 L13 5.5"
        strokeDasharray="1.5 1.5"
        strokeWidth="0.9"
      />
    </>
  ),
  harmBat: svg(
    <path
      d="M10 7.5 L9 4.5 L8.2 7.2 Q5 6.5 1 4.5 Q3 8 2 11.5 Q4.5 10.5 6.5 13 Q8.5 12 10 15.5 Q11.5 12 13.5 13 Q15.5 10.5 18 11.5 Q17 8 19 4.5 Q15 6.5 11.8 7.2 L11 4.5 Z"
      fill="currentColor"
      fillOpacity="0.25"
    />
  ),
  harmButterfly: svg(
    <>
      <path
        d="M10 9 Q6 1.5 2.5 3.5 Q1 7 4 9.5 Q6.5 10.5 10 9 Z M10 9 Q14 1.5 17.5 3.5 Q19 7 16 9.5 Q13.5 10.5 10 9 Z"
        fill="currentColor"
        fillOpacity="0.25"
      />
      <path
        d="M10 10 Q6 10.5 4.5 13.5 Q5 17 7.5 16 Q9.5 14 10 10 Z M10 10 Q14 10.5 15.5 13.5 Q15 17 12.5 16 Q10.5 14 10 10 Z"
        fill="currentColor"
        fillOpacity="0.25"
      />
      <path d="M10 6.5 L10 16 M10 6.5 L8.5 3.5 M10 6.5 L11.5 3.5" />
    </>
  ),
  harmCrab: svg(
    <>
      <ellipse cx="10" cy="12.5" rx="5" ry="3.3" fill="currentColor" fillOpacity="0.25" />
      <path d="M6.5 10 Q4 8.5 4 6.5 M13.5 10 Q16 8.5 16 6.5" />
      <path
        d="M4 6.5 Q1.8 5.5 2.6 3 L4.3 5 L5.4 2.8 Q6.5 5.5 4 6.5 Z M16 6.5 Q18.2 5.5 17.4 3 L15.7 5 L14.6 2.8 Q13.5 5.5 16 6.5 Z"
        fill="currentColor"
        fillOpacity="0.25"
      />
      <path d="M5.3 13 L2 14.5 M5.6 14.5 L2.8 17 M14.7 13 L18 14.5 M14.4 14.5 L17.2 17" />
    </>
  ),
  harmShark: svg(
    <path
      d="M19 12 Q14.5 8.5 10 9 L11.5 3.5 L6.5 9.3 Q4.5 10 3.5 11 L1 7 L2 12 L1 17 L3.5 13.2 Q6 15 9 15 L8.3 17.5 L11 15 Q16 15 19 12 Z"
      fill="currentColor"
      fillOpacity="0.25"
    />
  )
} satisfies Record<string, ReactNode>
