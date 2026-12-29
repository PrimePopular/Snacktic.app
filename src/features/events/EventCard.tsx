import { useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { useCardActions } from '../feed';
import { HeartIcon, ShareIcon } from '../feed/FeedCard';
import { CardArt } from '../feed/CardArt';
import { Thumb } from '../../shared/Thumb';
import type { DetailLink } from '../feed';
import { googleMapsUrl, linkLabel, phoneHref, safeLink } from '../../shared/url';
import { getRewardSettings } from '../points';
import { recordInterest } from '../recommendations';
import { trackOpen } from '../badges/badgeService';
import { beginEventOpen, claimEventPoints, eventImageUrl, eventRewarded, rememberEventRewarded } from './eventsService';
import type { EventCategory, EventItem } from './events.types';
import { trackPageX } from '../page-x/pageXService';
import { EventView, useCountdown } from './EventView';
import { eventShareLink, getGoingInfo, goingLine, linkedEvent, setGoing } from './goingService';
import type { GoingInfo } from './goingService';
import { shareEvent } from './eventShareCard';
import { addToCalendar } from './calendar';
import { toast } from '../../shared/toast';
import './events.css';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const dayMonthFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const longFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** "Happening now", "Today 9:00 PM", "Tomorrow 2:00 PM", "Sat 6:00 PM" or "12 Dec 6:00 PM". */
function whenLabel(startsAt: string, expiresAt: string, now: Date = new Date()): string {
  const start = new Date(startsAt);
  const end = new Date(expiresAt);
  if (start <= now && end > now) {
    const left = Math.round((startOfDay(end) - startOfDay(now)) / 86_400_000);
    return left >= 1 ? `Happening now · ends ${left === 1 ? 'tomorrow' : `${weekdayFormat.format(end)} ${dayMonthFormat.format(end)}`}` : `Happening now · ends today ${timeFormat.format(end)}`;
  }
  const days = Math.round((startOfDay(start) - startOfDay(now)) / 86_400_000);
  const day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days > 1 && days < 7 ? weekdayFormat.format(start) : dayMonthFormat.format(start);
  return days >= 2 ? `${day} ${timeFormat.format(start)} · in ${days} days` : `${day} ${timeFormat.format(start)}`;
}

function fullWhen(startsAt: string, expiresAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(expiresAt);
  const sameDay = startOfDay(start) === startOfDay(end);
  return `${longFormat.format(start)} until ${sameDay ? timeFormat.format(end) : longFormat.format(end)}`;
}

interface EventCardProps {
  event: EventItem;
  category?: EventCategory;
  /** The large card used in Discover. */
  big?: boolean;
}

/**
 * An event card. Tap it and the details open as a full-height sheet, with like, share and buttons to
 * reach the organiser. Opening, liking and contacting all teach the feed what this student likes.
 */
const autoOpened = new Set<string>();

export function EventCard({ event, category, big = false }: EventCardProps) {
  const [open, setOpen] = useState(() => { const l = linkedEvent(); if (l && l.ev === event.id && !autoOpened.has(event.id)) { autoOpened.add(event.id); return true; } return false; });
  const { status, profile } = useAuth();
  const [earned, setEarned] = useState(0);
  const [info, setInfo] = useState<GoingInfo>({ count: 0, mine: false, names: [], friends: [] });
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { let on = true; void getGoingInfo(event.id).then((i) => on && setInfo(i)); return () => { on = false; }; }, [event.id, status]);

  // Page X: opening an event fills the invisible meter a little.
  useEffect(() => {
    if (open && status === 'signed-in') trackPageX('event');
  }, [open, status]);

  // Points for looking at the event: the clock runs on the server; the amount is not shown until it is earned.
  useEffect(() => {
    if (!open || event.points <= 0 || status !== 'signed-in' || eventRewarded(event.id)) return;
    let cancelled = false;
    let timer: number | undefined;
    void beginEventOpen(event.id).then(async () => {
      if (cancelled) return;
      const seconds = (await getRewardSettings()).eventViewSeconds;
      if (cancelled) return;
      timer = window.setTimeout(() => {
        void claimEventPoints(event.id).then((points) => {
          rememberEventRewarded(event.id);
          if (!cancelled && points > 0) {
            setEarned(points);
            window.setTimeout(() => setEarned(0), 3500);
          }
        });
      }, seconds * 1000 + 300);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, event.id, event.points, status]);
  const when = whenLabel(event.startsAt, event.expiresAt);
  const imageUrl = event.imagePath ? eventImageUrl(event.imagePath) : null;
  const actions = useCardActions({
    kind: 'event',
    id: event.id,
    categoryId: event.categoryId,
    title: event.name,
    shareText: `${event.name} · ${when}${event.locationText ? ` · ${event.locationText}` : ''}. Come with me!`,
    card: { kind: 'Event', imageUrl, lines: [when, event.locationText] },
    link: eventShareLink(event.id, profile?.id),
  });

  const link = safeLink(event.contactLink);
  const phone = phoneHref(event.contactPhone);
  const links: DetailLink[] = [];
  if (link) links.push({ href: link, label: linkLabel(link), primary: true, onClick: () => recordInterest(event.categoryId, 3) });
  if (phone) links.push({ href: phone, label: `Call ${event.contactPhone.trim()}`, onClick: () => recordInterest(event.categoryId, 3) });

  const cd = useCountdown(event);
  const toggleSave = () => { const was = actions.saved; actions.toggle(); setNote(was ? 'Removed from saved' : 'Saved'); window.setTimeout(() => setNote(''), 2500); };
  const mapUrl = googleMapsUrl({ address: event.locationText }) || undefined;
  const line = goingLine(info);
  const tint = (event.categoryId ?? 0) % 3;

  async function toggleGoing() {
    if (status !== 'signed-in') { setNote('Create a free account to say you are going.'); window.setTimeout(() => setNote(''), 3500); return; }
    const next = !info.mine;
    setBusy(true);
    setInfo((i) => ({ ...i, mine: next, count: Math.max(0, i.count + (next ? 1 : -1)) }));
    try {
      await setGoing(event.id, next);
      if (next) { recordInterest(event.categoryId, 5); setAsk(true); } else setAsk(false);
      toast(next ? "You're going. It shows on your profile." : 'Removed from your Going list', 'ok');
    } catch (e) {
      setInfo((i) => ({ ...i, mine: !next, count: Math.max(0, i.count + (next ? -1 : 1)) }));
      setNote(e instanceof Error ? e.message : 'Something went wrong.');
      window.setTimeout(() => setNote(''), 3500);
    }
    setBusy(false);
  }
  async function shareCard() {
    const r = await shareEvent(event, imageUrl, when, eventShareLink(event.id, profile?.id));
    setNote(r === 'copied' ? 'Link copied' : r === 'failed' ? "Couldn't share" : '');
    if (r !== 'failed') setAsk(false);
    window.setTimeout(() => setNote(''), 2500);
  }

  return (
    <>
      <article className={`ev-tile${big ? ' ev-tile--big' : ''}`}>
        <button type="button" className="ev-tile__open" aria-haspopup="dialog" aria-label={`Open ${event.name}`} onClick={() => { recordInterest(event.categoryId, 2); trackOpen('event', event.id); setOpen(true); }}>
          <span className={`ev-tile__media ${imageUrl ? '' : `feed-card__media--tint${tint}`}`}>
            {imageUrl ? (event.imagePath ? (<><Thumb path={event.imagePath} className="ev-bg" /><Thumb path={event.imagePath} className="ev-fit" /></>) : (<><img src={imageUrl} alt="" className="ev-bg" loading="lazy" decoding="async" /><img src={imageUrl} alt="" className="ev-fit" loading="lazy" decoding="async" /></>)) : <CardArt />}
          </span>
          <span className="ev-tile__shade" />
          <span className="ev-tile__top">
            {category?.name ? <span className="ev-chip">{category.name}</span> : <span />}
            <span className={`ev-chip${cd.live ? ' ev-chip--live' : ''}`}>{cd.text}</span>
          </span>
          <span className="ev-tile__text">
            <span className="ev-tile__title">{event.name}</span>
            <span className="ev-tile__meta">{when}{event.locationText ? ` · ${event.locationText}` : ''}</span>
            {line && <span className="ev-tile__going">{line}</span>}
          </span>
        </button>
        {note && <span className="ev-status" role="status">{note}</span>}
        <div className="ev-tile__row">
          <button type="button" className={`ev-go${info.mine ? ' ev-go--on' : ''}`} aria-pressed={info.mine} disabled={busy} onClick={() => void toggleGoing()}>{info.mine ? "Going ✓" : "I'm going"}</button>
          <button type="button" className="ev-round" aria-pressed={actions.saved} aria-label={actions.saved ? `Remove ${event.name} from saved` : `Save ${event.name}`} onClick={toggleSave}><HeartIcon filled={actions.saved} /></button>
          {mapUrl && (
            <a className="ev-round" href={mapUrl} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${event.name}`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.800-7 11-7 11Z" /><circle cx="12" cy="10" r="2.500" /></svg>
            </a>
          )}
          <button type="button" className="ev-round" aria-label={`Add ${event.name} to my calendar`} title="Add to my calendar" onClick={() => addToCalendar(event, 'https://snacktic.com')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18M12 13v5M9.500 15.500h5" /></svg>
          </button>
          <button type="button" className="ev-round" aria-label={`Share ${event.name}`} onClick={() => void shareCard()}><ShareIcon /></button>
        </div>
      </article>
      {open && (
        <EventView
          event={event}
          imageUrl={imageUrl}
          categoryName={category?.name}
          when={fullWhen(event.startsAt, event.expiresAt)}
          info={info}
          saved={actions.saved}
          status={note || actions.status}
          busy={busy}
          askWho={ask}
          mapUrl={mapUrl}
          links={links}
          onClose={() => setOpen(false)}
          onGoing={() => void toggleGoing()}
          onSave={toggleSave}
          onShare={() => void shareCard()}
          onDismissAsk={() => setAsk(false)}
        />
      )}
      {earned > 0 && (
        <p className="event-earned" role="status">
          +{earned} Crumb {earned === 1 ? 'Point' : 'Points'} for looking at this event
        </p>
      )}
    </>
  );
}
