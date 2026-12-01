/**
 * The Snacktic guide: a friendly cookie. "burst" makes it pop out with a bounce, and the arm waves. The eyes blink on their own.
 * People who prefer less motion see it still (the CSS turns the animations off).
 */
export function Mascot({ size = 96, burst = false, wave = true }: { size?: number; burst?: boolean; wave?: boolean }) {
  return (
    <svg className={`mascot${burst ? ' mascot--burst' : ''}${wave ? ' mascot--wave' : ''}`} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Snacktic guide, a smiling cookie">
      <g className="mascot__arm">
        <rect x="88" y="52" width="26" height="12" rx="6" fill="#e0a45a" stroke="#35231f" strokeWidth="4" />
        <circle cx="112" cy="58" r="8" fill="#e0a45a" stroke="#35231f" strokeWidth="4" />
      </g>
      <circle cx="58" cy="64" r="44" fill="#e0a45a" stroke="#35231f" strokeWidth="5" />
      <circle cx="34" cy="44" r="5" fill="#35231f" />
      <circle cx="82" cy="40" r="4.5" fill="#35231f" />
      <circle cx="40" cy="92" r="4.5" fill="#35231f" />
      <circle cx="74" cy="94" r="5" fill="#35231f" />
      <g className="mascot__eyes">
        <ellipse cx="45" cy="62" rx="5" ry="7" fill="#35231f" />
        <ellipse cx="71" cy="62" rx="5" ry="7" fill="#35231f" />
        <circle cx="46.5" cy="59" r="1.8" fill="#fff" />
        <circle cx="72.5" cy="59" r="1.8" fill="#fff" />
      </g>
      <path d="M44 78c5 8 21 8 26 0" fill="none" stroke="#35231f" strokeWidth="4" strokeLinecap="round" />
      <circle cx="36" cy="74" r="5" fill="#e96b73" opacity="0.55" />
      <circle cx="80" cy="74" r="5" fill="#e96b73" opacity="0.55" />
    </svg>
  );
}
