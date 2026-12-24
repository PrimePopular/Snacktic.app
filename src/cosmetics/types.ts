/**
 * Cosmetics: things that only change how a profile looks. One file per item in src/cosmetics/items/, then one line in src/cosmetics/index.ts.
 * See docs/COSMETICS_GUIDE.md for the rules. Nothing here changes points, games or any other rule.
 */
export type CosmeticKind = 'banner' | 'frame' | 'title' | 'theme' | 'badge';

export interface Cosmetic {
  /** Letters, digits and dashes only. Never change it after people own it. */
  id: string;
  kind: CosmeticKind;
  name: string;
  /** One short line shown in the shop. */
  blurb: string;
  /** Price in points. 0 means it cannot be bought (an unlock, a gift or a seasonal drop). */
  price: number;
  /** Optional: how it is unlocked when it is not for sale, shown to people. */
  unlock?: string;
  /** banner: a CSS background (gradient, or url('/cosmetics/name.webp')). */
  background?: string;
  /** banner: a CSS animation name from your own css, to move it. Must respect reduced motion. */
  animation?: string;
  /** frame: CSS applied around the round avatar (ring, glow). */
  frameCss?: string;
  /** title: a short line shown under the name, 24 letters at most. */
  text?: string;
  /** theme: CSS variables the profile page uses. */
  vars?: Record<string, string>;
  /** badge: a small emoji or a path to a small image. */
  icon?: string;
}
