import { decayed } from './interests';

/**
 * What each student likes in the news, by topic name (sports, music, tech...). Like the event interests, this stays only on their own
 * device and fades with a two-week half-life, so the news follows changing tastes.
 */
const KEY = 'snacktic.topics';

interface Entry {
  score: number;
  at: number;
}

function read(): Record<string, Entry> {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Entry>) : {};
  } catch {
    return {};
  }
}

/** Adds interest in a topic. Weights used: like 4, read or watch 2, open 1. */
export function recordTopic(topic: string, weight: number, now: number = Date.now()): void {
  const data = read();
  const previous = data[topic] ? decayed(data[topic], now) : 0;
  data[topic] = { score: previous + weight, at: now };
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage unavailable (private mode): the news just stays unpersonalised */
  }
}

/** Current (faded) interest per topic. */
export function getTopicAffinities(now: number = Date.now()): Map<string, number> {
  const out = new Map<string, number>();
  for (const [topic, entry] of Object.entries(read())) {
    const value = decayed(entry, now);
    if (value > 0.01) out.set(topic, value);
  }
  return out;
}
