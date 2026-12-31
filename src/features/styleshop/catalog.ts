/** What each style item looks like. The database only knows slug, kind, price and stock; the looks live here and in styleshop.css. */
export type StyleKind = 'theme' | 'background' | 'frame' | 'decoration' | 'layout' | 'effect' | 'badge' | 'avatar' | 'poststyle' | 'postframe';
export interface StyleDef { name: string; hex?: string; emoji?: string; color?: string; note?: string }

export const SECTIONS: { kind: StyleKind; label: string; hint: string; key: string }[] = [
  { kind: 'theme', label: 'Colours', key: 'theme', hint: 'The main colour of your profile: buttons, name underline and rings.' },
  { kind: 'background', label: 'Backgrounds', key: 'bg', hint: 'What sits behind your picture, name and bio.' },
  { kind: 'frame', label: 'Frames', key: 'frame', hint: 'A ring around your profile picture.' },
  { kind: 'decoration', label: 'Decorations', key: 'deco', hint: 'A little extra on your profile picture.' },
  { kind: 'layout', label: 'Layouts', key: 'layout', hint: 'How your whole profile is arranged and written. One tap restyles everything.' },
  { kind: 'effect', label: 'Effects', key: 'fx', hint: 'Moving sparkle over your profile card.' },
  { kind: 'badge', label: 'Badges', key: 'pin', hint: 'Cosmetic badges. They do nothing except look good next to your name.' },
  { kind: 'avatar', label: 'Avatars', key: 'avatar', hint: 'A drawn picture instead of a photo. You can go back to your own photo any time.' },
  { kind: 'poststyle', label: 'Post looks', key: 'post', hint: 'How your posts look to everyone who scrolls past them.' },
  { kind: 'postframe', label: 'Post colours', key: 'pframe', hint: 'Extra colour backgrounds for text posts. Pick them in the composer when you write.' },
];

export const CATALOG: Record<string, StyleDef> = {
  'theme-orange': { name: 'Orange', hex: '#ff9f43', note: 'The normal look' }, 'theme-pink': { name: 'Pink', hex: '#ff8fab' }, 'theme-lilac': { name: 'Lilac', hex: '#c9a7ff' },
  'theme-mint': { name: 'Mint', hex: '#7bd88f' }, 'theme-sky': { name: 'Sky', hex: '#7cc4ff' }, 'theme-lemon': { name: 'Lemon', hex: '#ffd23f' },
  'theme-coral': { name: 'Coral', hex: '#ff7f6e' }, 'theme-sand': { name: 'Sand', hex: '#e8c9a0' }, 'theme-custom': { name: 'Your own colour', hex: '#ff9f43', note: 'Pick any colour you like' },
  'bg-dots': { name: 'Dots' }, 'bg-stripes': { name: 'Stripes' }, 'bg-grid': { name: 'Notebook grid' }, 'bg-checks': { name: 'Checks' },
  'bg-sunrise': { name: 'Sunrise' }, 'bg-confetti': { name: 'Confetti' }, 'bg-waves': { name: 'Waves' }, 'bg-aurora': { name: 'Aurora' },
  'frame-dashed': { name: 'Dashed' }, 'frame-ink': { name: 'Bold ink' }, 'frame-double': { name: 'Double ring' }, 'frame-glow': { name: 'Glow' }, 'frame-gold': { name: 'Gold' }, 'frame-rainbow': { name: 'Rainbow' },
  'deco-sparkle': { name: 'Sparkles', emoji: '✨' }, 'deco-flower': { name: 'Flower', emoji: '🌸' }, 'deco-phones': { name: 'Headphones', emoji: '🎧' },
  'deco-cap': { name: 'Graduation cap', emoji: '🎓' }, 'deco-flame': { name: 'Flame', emoji: '🔥' }, 'deco-crown': { name: 'Crown', emoji: '👑' },
  'layout-classic': { name: 'Classic', note: 'Centred, the normal look' }, 'layout-left': { name: 'Left', note: 'Everything lines up on the left' },
  'layout-poster': { name: 'Poster', note: 'Left, flat, heavy name' }, 'layout-notebook': { name: 'Notebook', note: 'Serif name, soft tint' },
  'layout-playful': { name: 'Playful', note: 'Round name, bounces in' }, 'layout-neon': { name: 'Neon', note: 'Mono name, pops in' },
  'fx-sparkle': { name: 'Twinkle' }, 'fx-snow': { name: 'Snowfall' }, 'fx-confetti': { name: 'Confetti rain' },
  'badge-fresher': { name: 'Fresher', emoji: '🌱', color: '#3aa76d' }, 'badge-hype': { name: 'Hype', emoji: '📣', color: '#e8456b' }, 'badge-snack': { name: 'Snack lord', emoji: '🍪', color: '#b9722f' },
  'badge-owl': { name: 'Night owl', emoji: '🦉', color: '#5a4fcf' }, 'badge-star': { name: 'Star', emoji: '⭐', color: '#e0a800' }, 'badge-vibes': { name: 'Vibes', emoji: '🪩', color: '#c13ad8' },
  'avatar-fox': { name: 'Fox' }, 'avatar-cat': { name: 'Cat' }, 'avatar-frog': { name: 'Frog' }, 'avatar-bear': { name: 'Bear' },
  'avatar-panda': { name: 'Panda' }, 'avatar-owl': { name: 'Owl' }, 'avatar-ghost': { name: 'Ghost' }, 'avatar-robot': { name: 'Robot' },
  'pstyle-paper': { name: 'Paper', note: 'Cream card, serif text' }, 'pstyle-ink': { name: 'Bold ink', note: 'Thick dark outline' }, 'pstyle-sticker': { name: 'Sticker', note: 'Offset shadow' },
  'pstyle-neon': { name: 'Neon edge', note: 'Glowing border' }, 'pstyle-gold': { name: 'Gold edge', note: 'Golden side stripe' }, 'pstyle-glass': { name: 'Frosted', note: 'Soft glass look' },
  'pframe-sakura': { name: 'Sakura' }, 'pframe-mint': { name: 'Fresh mint' }, 'pframe-sunburst': { name: 'Sunburst' }, 'pframe-midnight': { name: 'Midnight' }, 'pframe-ink': { name: 'Ink' }, 'pframe-gold': { name: 'Gold' },
  'badge-brain': { name: 'Big brain', emoji: '🧠', color: '#e8738f' }, 'badge-rich': { name: 'I am rich', emoji: '💰', color: '#d4a017' },
};
export const itemDef = (slug: string): StyleDef => CATALOG[slug] ?? { name: slug };
export const kindOf = (slug: string): StyleKind | null => {
  const p = slug.split('-')[0];
  return p === 'theme' ? 'theme' : p === 'bg' ? 'background' : p === 'frame' ? 'frame' : p === 'deco' ? 'decoration' : p === 'layout' ? 'layout' : p === 'fx' ? 'effect' : p === 'badge' ? 'badge' : p === 'avatar' ? 'avatar' : p === 'pstyle' ? 'poststyle' : p === 'pframe' ? 'postframe' : null;
};
