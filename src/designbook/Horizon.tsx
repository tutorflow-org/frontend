// The long curves echo the loop in the wordmark. Kept behind the workspace in both themes.
export function Horizon() {
  return (
    <div aria-hidden className="fd-horizon">
      <svg viewBox="0 0 1280 400" preserveAspectRatio="none" fill="none">
        <defs>
          <linearGradient id="ridge" x1="0%" x2="95%" y1="55%" y2="10%">
            <stop stopColor="var(--fl-haze)" stopOpacity="0" />
            <stop offset=".58" stopColor="var(--fl-haze)" stopOpacity=".78" />
            <stop offset="1" stopColor="var(--fl-haze)" stopOpacity=".25" />
          </linearGradient>
          <linearGradient id="mist" x1="20%" y1="20%" x2="80%" y2="68%">
            <stop stopColor="var(--fl-dusk)" stopOpacity=".6" />
            <stop offset="1" stopColor="var(--fl-canvas)" stopOpacity=".2" />
          </linearGradient>
          <linearGradient id="sunrise" x1="25%" x2="55%" y1="0%" y2="100%">
            <stop stopColor="var(--fl-glow)" />
            <stop offset="1" stopColor="var(--fl-paper)" stopOpacity=".25" />
          </linearGradient>
        </defs>
        <circle cx="912" cy="142" r="52" fill="url(#sunrise)" />
        <path
          d="M0 308Q342 220 582 205C830 190 940 32 1120 95Q1200 125 1280 52V400H0Z"
          fill="url(#ridge)"
        />
        <path d="M0 233Q375 250 608 135C801 40 961 298 1280 100V400H0Z" fill="url(#mist)" />
        <path d="M0 159C478 365 615 46 876 173Q1060 250 1280 120V400H0Z" fill="url(#ridge)" />
        <g stroke="var(--fl-panel)" opacity=".65" strokeWidth="1.5">
          <path d="M407 235C673 207 685 83 953 151S1158 115 1310 112" />
          <path d="M425 246C673 220 698 85 954 158S1166 129 1312 117" opacity=".6" />
        </g>
      </svg>
    </div>
  )
}
