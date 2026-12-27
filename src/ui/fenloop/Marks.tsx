import type { SVGProps } from 'react'

type MarkProps = SVGProps<SVGSVGElement> & { size?: number }

// 24 px grid. A curved outline, a translucent fold and a small contrasting stroke.
function mark(outline: string, fold: string, detail: string) {
  return function Mark({ size = 24, ...props }: MarkProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        <path d={fold} stroke="none" fill="currentColor" opacity=".16" />
        <path d={outline} />
        <path d={detail} stroke="var(--fl-nib, currentColor)" strokeWidth="2" />
      </svg>
    )
  }
}

export const Nest = mark(
  'M3.3 10.1 9.7 4q2.3-2.2 4.6 0l6.4 6.1q1 1 .8 2.4l-.9 6q-.4 2.5-3.1 2.5h-11q-2.7 0-3.1-2.5l-.9-6q-.2-1.4.8-2.4Z',
  'M3 11 12 3l9 8-7.5-2a6 6 0 0 0-4 0Z M9 21v-4a3 3 0 0 1 6 0v4',
  'M9 20.7V17a3 3 0 0 1 6 0v3.7',
)
export const Almanac = mark(
  'M3 9h18M7 2v4m10-4v4M3 8q0-4 4-4h10q4 0 4 4v7q0 6-7 6H7q-4 0-4-4Z',
  'M3 9V7q0-3 4-3h10q4 0 4 3v2H3m11 12 7-7v2q-1 5-7 5',
  'M7.5 13h3m-3 4h1m6.5-4h1',
)
export const Pair = mark(
  'M3 20c0-4.2 2.4-6.2 6.2-6.2s6.3 2 6.3 6.2M12.9 7.3a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 1 1 7.4 0Z',
  'M3 20q0-6 6.3-6t6.2 6ZM6 6q0 5 7 2c-2 5-8 3-7-2',
  'M16.4 4.2c3.6.4 4 5.2.3 6.3M17.9 14q3.5 1.2 3.5 5',
)
export const Folio = mark(
  'M4 7q0-4 4-4h6l6 6v8q0 4-4 4H8q-4 0-4-4ZM13.5 3.5V7q0 2.5 2.5 2.5h3.5',
  'M13.5 3.5V7q0 2.5 2.5 2.5h3.5ZM4 18l16-4v3q0 4-4 4H8q-4 0-4-3',
  'm8 14 2.3 2.4 5-5',
)
export const Leaves = mark(
  'M12 6.5C9.4 4 6.2 3.8 2.5 4.6v13.6c3.7-.8 6.9-.5 9.5 2 2.6-2.5 5.8-2.8 9.5-2V4.6c-3.7-.8-6.9-.6-9.5 1.9Zm0 0v13',
  'M12 20V6.5Q16 3 21.5 4.6v13.6Q16 17 12 20',
  'M6 9q1 0 2.5.8M6 13l1.5.3',
)
export const Purse = mark(
  'M3 8q0-2.4 2.4-3L16 2.7q2-.3 2 1.7V7M3.4 6.8H17q4 0 4 4v6q0 4-4 4H7q-4 0-4-4V8',
  'M4 7q0-1.5 2-2L17 2.5V7m4 10h-4a3 3 0 1 1 0-6h4',
  'M20.5 11H17a3 3 0 0 0 0 6h3.5',
)
export const Pocket = mark(
  'M3 15V6q0-2.5 2.5-2.5h4L13 7h5q2.5 0 2.5 2v1M6.5 20.5q-4 0-3.4-4l.6-3Q4 10 8 10h11q3.4 0 2.7 3l-1 4q-.6 3.5-4.2 3.5Z',
  'M3 15V6q0-2.5 2.5-2.5h4L13 7h5q2.5 0 2.5 2v1H7q-4 0-4 5',
  'M8 14.5h4',
)
export const Chime = mark(
  'M5.2 9a6.8 6.8 0 1 1 13.6 0q0 3.2 1.7 5.7 1.4 2.5-2.4 2.5H5.9q-3.8 0-2.4-2.5Q5.2 12.2 5.2 9Z',
  'M5 8q0 5-2 8l17 1Q9 15 8 4Z',
  'M9.6 20q2.4 2.7 4.8 0',
)
export const Night = mark(
  'M9 3a9.4 9.4 0 1 0 12 12A9.2 9.2 0 0 1 9 3Z',
  'M9 3a9.4 9.4 0 1 0 12 12Q4 20 9 3',
  'M17.3 3.6v5.6M14.5 6.4h5.6',
)
export const Daylight = mark(
  'M17.5 12a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0ZM2 12h1.7m16.6 0H22M12 2v1.7m0 16.6V22',
  'M17.5 12A5.5 5.5 0 1 1 9 7q-2 8 8.5 5',
  'm5 5 1 1m12 12 1 1M5 19l1-1M18 6l1-1',
)
export const Timepiece = mark(
  'M20.9 12a8.9 8.9 0 1 1-17.8 0 8.9 8.9 0 1 1 17.8 0Z',
  'M12 12V3q9 0 9 9 0 3-1.8 5Z',
  'M12 7v5l3.6 2',
)
export const MailPlus = mark(
  'M13 5H6Q2.5 5 2.5 9v6.5q0 4 4 4h11q4 0 4-4V12M3 7l7 5.5q2 1.5 4 0l2.4-2',
  'M3 7l8.8 7L3 18V7m17.5 12-5-7 5 4',
  'M19 3v6m-3-3h6',
)
export const Pile = mark(
  'm3 8 8-4q1-.5 2 0l8 4q1 .5 0 1l-8 4q-1 .5-2 0L3 9Q2 8.5 3 8Zm0 5 9 4.5 9-4.5',
  'm3 8 9-4.5L21 8l-9 5Z',
  'm3.5 17 8.5 4 8.5-4',
)
export const Scholar = mark(
  'm2 9 10-5 10 5-10 5ZM6 11.5v5q5.5 5.2 12 0v-5',
  'M2 9 12 4l10 5-10 5Z',
  'M21 10v6',
)
export const Easel = mark(
  'M3 4h18M4 4v10q0 2 2 2h12q2 0 2-2V4M12 16v2m-4 3 4-3 4 3',
  'M4 14 20 7v7q0 2-2 2H6q-2 0-2-2',
  'm8 11 3-3 2 2 3-3',
)
export const Sheet = mark(
  'M4 7q0-4 4-4h6l6 6v8q0 4-4 4H8q-4 0-4-4ZM13.5 3.5V7q0 2.5 2.5 2.5h3.5',
  'M13.5 3.5V7q0 2.5 2.5 2.5h3.5ZM4 18l16-4v3q0 4-4 4H8q-4 0-4-3',
  'M8 12h5m-5 4h3',
)
export const Loupe = mark(
  'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z',
  'M17 10A7 7 0 1 1 7 4q-2 10 10 6',
  'm15.3 15.3 5.2 5.2',
)
