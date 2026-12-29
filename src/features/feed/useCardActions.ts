import { useEffect, useRef, useState } from 'react';
import { isSaved, recordInterest, toggleSaved } from '../recommendations';
import type { SavedKind } from '../recommendations';
import { shareCard } from '../share/shareCard';
import type { CardSpec } from '../share/shareCard';
import { shareContent } from './share';
import { heartPop } from './heartPop';

interface Options {
  kind: SavedKind;
  id: string;
  categoryId: number | null;
  title: string;
  shareText: string;
  /** When given, sharing sends a Snacktic picture card instead of plain text. */
  card?: { kind: CardSpec['kind']; imageUrl: string | null; lines?: string[] };
  /** The link people open (for example an event link that credits you). */
  link?: string;
}

/**
 * The like (heart) and share actions for one card, shared by the card and its details sheet so they
 * always agree. Liking saves it on this device and strongly teaches the feed what this student likes.
 */
export function useCardActions({ kind, id, categoryId, title, shareText, card, link }: Options) {
  const [saved, setSaved] = useState(() => isSaved(kind, id));
  const [status, setStatus] = useState('');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function flash(message: string) {
    setStatus(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus(''), 2500);
  }

  function toggle() {
    const now = toggleSaved(kind, id);
    setSaved(now);
    heartPop(now);
    if (now) recordInterest(categoryId, 4);
  }

  async function share() {
    const result = card ? await shareCard({ kind: card.kind, title, imageUrl: card.imageUrl, lines: card.lines }, shareText, link) : await shareContent(title, shareText, link);
    if (result === 'copied') flash('Link copied');
    if (result === 'failed') flash("Couldn't share");
  }

  return { saved, status, toggle, share };
}
