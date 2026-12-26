export type MascotPose = 'hello' | 'yay' | 'yummy' | 'sleepy' | 'hm' | 'letsgo' | 'ouch' | 'whoa';
export type MascotMood = 'idle' | 'hop' | 'shake' | 'cheer';

const ALT: Record<MascotPose, string> = {
  hello: 'The Snacktic mascot waving', yay: 'The Snacktic mascot cheering', yummy: 'The Snacktic mascot eating a cookie', sleepy: 'The Snacktic mascot sleeping',
  hm: 'The Snacktic mascot thinking', letsgo: 'The Snacktic mascot in sunglasses', ouch: 'The Snacktic mascot with a plaster', whoa: 'The Snacktic mascot surprised',
};

/**
 * The Snacktic mascot. Pick a pose to match the moment: hello (welcome), yay (won, done), yummy, sleepy (waiting, nothing here),
 * hm (thinking, empty), letsgo (ready), ouch (lost, error), whoa (surprise). It floats gently; people who prefer less motion see it still.
 */
export function Mascot({ pose = 'hello', size = 84, mood = 'idle', burst = false }: { pose?: MascotPose; size?: number; mood?: MascotMood; burst?: boolean; lookAt?: { x: number; y: number } | null }) {
  return (
    <span className={`mascot mascot--${mood}${burst ? ' mascot--burst' : ''}`} style={{ width: size, height: size }}>
      <img src={`/mascot/${pose}.webp`} alt={ALT[pose]} width={size} height={size} draggable={false} />
    </span>
  );
}
