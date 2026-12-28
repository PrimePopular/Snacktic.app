/** The animated banners that ship with the app. Price, rarity, limits and dates live in the database, set by the owner. */
export interface BannerInfo { slug: string; name: string; line: string }

export const BANNER_CATALOG: BannerInfo[] = [
  { slug: 'moonlit-jasmine', name: 'Moonlit Jasmine', line: 'White blooms opening under a quiet moon.' },
  { slug: 'ember-lily', name: 'Ember Lily', line: 'A lily glowing like a coal.' },
  { slug: 'crimson-farewell', name: 'Crimson Farewell', line: 'Red spider lilies drifting in the dark.' },
  { slug: 'burning-bouquet', name: 'Burning Bouquet', line: 'Flowers made of flame.' },
  { slug: 'digit-galaxy', name: 'Digit Galaxy', line: 'A galaxy built from falling numbers.' },
  { slug: 'ice-bloom', name: 'Ice Bloom', line: 'A flower that grew out of frost.' },
  { slug: 'phoenix-bloom', name: 'Phoenix Bloom', line: 'An ember opens a flower, and a phoenix rises from the light.' },
  { slug: 'christmas-window', name: 'Christmas Window', line: 'A tree lighting up in a window at midnight.' },
];

export const bannerInfo = (slug: string): BannerInfo => BANNER_CATALOG.find((b) => b.slug === slug) ?? { slug, name: slug.replace(/-/g, ' '), line: '' };

export const isAnimBanner = (key: string | null | undefined): boolean => !!key && key.startsWith('anim:');
export const animSlug = (key: string): string => key.slice(5);
