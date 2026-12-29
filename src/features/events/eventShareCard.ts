/** Shares an event as a Snacktic picture card (see features/share/shareCard.ts). */
import { shareCard } from '../share/shareCard';
import type { EventItem } from './events.types';

export function shareEvent(event: EventItem, imageUrl: string | null, when: string, link?: string): ReturnType<typeof shareCard> {
  const text = `${event.name} · ${when}${event.locationText ? ` · ${event.locationText}` : ''}. Come with me!`;
  return shareCard({ kind: 'Event', title: event.name, imageUrl, lines: [when, event.locationText] }, text, link);
}
