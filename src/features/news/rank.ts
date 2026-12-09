import type { NewsItem } from './news.types';
import { newsTopic } from './topics';

export interface RankedNews {
  item: NewsItem;
  topic: ReturnType<typeof newsTopic>;
}

/** Below this share of a student's news interest a topic counts as "not their usual pick". */
const LOW = 0.12;
/** Every Nth story is a deliberate discovery from outside their usual topics. */
const DISCOVER_EVERY = 3;

/**
 * Orders stories for one student. A new student gets the feed's own order (best first). Otherwise a story scores 50% on how much
 * the student likes its topic, 30% on freshness and 20% on how many students liked it, and every third story is swapped for one from a topic they rarely read, so the
 * feed keeps showing them something new instead of only what they already like.
 */
export function rankNews(items: readonly NewsItem[], affinity: ReadonlyMap<string, number>, now: number, random: () => number = Math.random): RankedNews[] {
  const tagged = items.map((item): RankedNews => ({ item, topic: newsTopic(item) }));
  let total = 0;
  for (const v of affinity.values()) total += v;
  if (total < 1) return tagged;

  const share = (r: RankedNews) => (affinity.get(r.topic) ?? 0) / total;
  const fresh = (r: RankedNews) => Math.max(0, 1 - (now - Date.parse(r.item.publishedAt)) / (3 * 86_400_000));
  const pop = (r: RankedNews) => Math.min(1, r.item.likeCount / 10);
  const score = (r: RankedNews) => 0.5 * share(r) + 0.3 * fresh(r) + 0.2 * pop(r);
  const result = tagged.slice().sort((a, b) => score(b) - score(a));

  for (let slot = DISCOVER_EVERY - 1; slot < result.length; slot += DISCOVER_EVERY) {
    const options = result.slice(slot + 1).filter((r) => share(r) < LOW);
    if (options.length === 0) break;
    const pick = options[Math.floor(random() * options.length)];
    result.splice(result.indexOf(pick), 1);
    result.splice(slot, 0, pick);
  }
  return result;
}

/** Students need this many likes before a story is shown as a full card to everyone. */
export const FULL_CARD_LIKES = 3;

/** Movie trailers and stories many students liked deserve a full card. Everything else is a quiet line in a News update. */
export function isFullCard(item: NewsItem): boolean {
  if (item.likeCount >= FULL_CARD_LIKES) return true;
  return item.source === 'youtube' && /\btrailer\b/i.test(item.title);
}

/** Groups stories two at a time for the News update block. */
export function pairUp(stories: readonly NewsItem[]): NewsItem[][] {
  const pairs: NewsItem[][] = [];
  for (let i = 0; i < stories.length; i += 2) pairs.push(stories.slice(i, i + 2));
  return pairs;
}
