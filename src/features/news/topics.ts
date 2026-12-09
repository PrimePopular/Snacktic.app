import type { NewsItem } from './news.types';

/** Every story gets one topic, decided by keywords in its headline and summary. Free, instant and easy to extend. */
export const TOPICS = ['sports', 'music', 'entertainment', 'tech', 'campus', 'business', 'health', 'politics', 'world'] as const;
export type Topic = (typeof TOPICS)[number] | 'general';

export const topicLabels: Record<Topic, string> = {
  sports: 'Sports',
  music: 'Music',
  entertainment: 'Movies and shows',
  tech: 'Tech',
  campus: 'School and campus',
  business: 'Money and business',
  health: 'Health',
  politics: 'Politics',
  world: 'World',
  general: 'General',
};

const WORDS: Record<(typeof TOPICS)[number], string[]> = {
  sports: ['football', 'soccer', 'match', 'goal', 'league', 'super eagles', 'nba', 'fifa', 'world cup', 'olympic', 'athlete', 'coach', 'premier league', 'champions league', 'basketball', 'boxing', 'tennis', 'sport'],
  music: ['music', 'song', 'album', 'artist', 'afrobeats', 'concert', 'rapper', 'singer', 'burna', 'wizkid', 'davido', 'tems', 'rema', 'lyrics', 'official video', 'dj'],
  entertainment: ['movie', 'film', 'nollywood', 'netflix', 'series', 'trailer', 'actor', 'actress', 'celebrity', 'tv show', 'big brother', 'comedy', 'skit'],
  tech: ['tech', 'app', 'iphone', 'android', 'ai', 'artificial intelligence', 'software', 'startup', 'google', 'microsoft', 'internet', 'cyber', 'phone', 'gadget', 'robot', 'chatgpt'],
  campus: ['university', 'student', 'school', 'campus', 'exam', 'jamb', 'waec', 'scholarship', 'lecturer', 'asuu', 'graduat*', 'admission', 'nysc', 'polytechnic'],
  business: ['economy', 'naira', 'dollar', 'bank', 'price', 'inflation', 'market', 'business', 'invest*', 'stock', 'salary', 'fuel', 'cbn', 'tax', 'jobs'],
  health: ['health', 'hospital', 'disease', 'malaria', 'vaccine', 'doctor', 'fitness', 'mental', 'nutrition', 'ncdc'],
  politics: ['president', 'senate', 'election', 'governor', 'minister', 'inec', 'apc', 'pdp', 'tinubu', 'government', 'assembly', 'court', 'police', 'protest'],
  world: ['ukraine', 'russia', 'china', 'usa', 'united states', 'europe', 'africa', 'un', 'war', 'climate', 'trump', 'israel', 'gaza'],
};

/** A word matches only as a whole word (so "app" no longer matches "approved"). A trailing * means "any ending" (graduat* matches graduate, graduation). */
const matcher = (word: string) => {
  const esc = word.replace(/\*$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(word.endsWith('*') ? `\\b${esc}` : `\\b${esc}(?:s|es)?\\b`, 'i');
};
const MATCHERS = Object.fromEntries(TOPICS.map((t) => [t, WORDS[t].map(matcher)])) as Record<(typeof TOPICS)[number], RegExp[]>;

/** The best-matching topic for a story. A word in the headline counts double. YouTube trending is mostly music and shows, so an unmatched video becomes "entertainment". */
export function newsTopic(item: Pick<NewsItem, 'title' | 'summary' | 'source'>): Topic {
  let best: Topic = item.source === 'youtube' ? 'entertainment' : 'general';
  let bestHits = 0;
  for (const topic of TOPICS) {
    let hits = 0;
    for (const re of MATCHERS[topic]) hits += re.test(item.title) ? 2 : re.test(item.summary) ? 1 : 0;
    if (hits > bestHits) {
      best = topic;
      bestHits = hits;
    }
  }
  return best;
}
