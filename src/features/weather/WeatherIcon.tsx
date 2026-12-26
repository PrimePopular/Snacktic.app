/** Drawn weather pictures, so no phone ever shows an empty square for a missing emoji. */
export function WeatherIcon({ emoji, size = 34 }: { emoji: string; size?: number }) {
  const sun = <circle cx="24" cy="24" r="9" fill="#ffd54a" />;
  const rays = (
    <g stroke="#ffd54a" strokeWidth="3" strokeLinecap="round">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M24 5v5" transform={`rotate(${a} 24 24)`} />)}
    </g>
  );
  const cloud = (dx = 0, dy = 0, fill = '#fff') => <path transform={`translate(${dx} ${dy})`} d="M14 34a7 7 0 0 1 1-13.9A9 9 0 0 1 32.5 19 6.5 6.5 0 0 1 33 34z" fill={fill} />;
  const drops = <g stroke="#cfe8ff" strokeWidth="3" strokeLinecap="round"><path d="M17 38l-2 5M25 38l-2 5M33 38l-2 5" /></g>;
  let art;
  if (emoji === '☀️') art = <>{rays}{sun}</>;
  else if (emoji === '🌙') art = <path d="M30 8a16 16 0 1 0 10 28A14 14 0 0 1 30 8z" fill="#ffe9a8" />;
  else if (emoji === '🌤️') art = <><g transform="translate(-6 -6) scale(.8)">{rays}{sun}</g>{cloud(2, 2)}</>;
  else if (emoji === '🌥️') art = <><g transform="translate(-4 -8) scale(.7)">{sun}</g>{cloud(0, 0)}</>;
  else if (emoji === '🌧️') art = <>{cloud(0, -4, '#e6eef7')}{drops}</>;
  else if (emoji === '🌦️') art = <><g transform="translate(-8 -8) scale(.65)">{sun}</g>{cloud(2, -4, '#e6eef7')}{drops}</>;
  else if (emoji === '⛈️') art = <>{cloud(0, -4, '#cfd8e3')}<path d="M26 28l-6 9h5l-3 8 9-11h-5z" fill="#ffd54a" /></>;
  else if (emoji === '🌫️') art = <><g stroke="#fff" strokeWidth="3" strokeLinecap="round"><path d="M8 18h32M12 25h28M8 32h32M14 39h24" /></g></>;
  else art = cloud();
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">{art}</svg>;
}
