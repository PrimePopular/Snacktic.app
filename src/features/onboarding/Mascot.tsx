export type MascotMood = 'idle' | 'hop' | 'shake' | 'cheer';

/**
 * The Snacktic guide: the real Snacktic cookie. It floats gently, hops when a new step starts, shakes when you tap the wrong place,
 * and cheers when you earn points. Change the key to replay a mood. People who prefer less motion see it still (the CSS turns it off).
 * (It used to have eyes that followed the tour; the owner asked for them to go.)
 */
export function Mascot({ size = 84, mood = 'idle', burst = false }: { size?: number; mood?: MascotMood; burst?: boolean; lookAt?: { x: number; y: number } | null }) {
  return (
    <span className={`mascot mascot--${mood}${burst ? ' mascot--burst' : ''}`} style={{ width: size, height: size }} role="img" aria-label="Snacktic guide, the cookie">
      <span className="mascot__cookie" />
    </span>
  );
}
