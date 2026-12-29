import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CardArt } from '../feed/CardArt';
import { HeartIcon, ShareIcon } from '../feed/FeedCard';
import type { DetailLink } from '../feed';
import type { EventItem } from './events.types';
import { goingLine } from './goingService';
import type { GoingInfo } from './goingService';
import { downloadIcs, googleCalendarUrl } from './calendar';
import './events.css';

/** "Starts in 2d 4h", "Starts in 3h 20m", "Happening now" or "Ended". Checked again every 30 seconds. */
export function countdown(ev: Pick<EventItem, 'startsAt' | 'expiresAt'>, now = Date.now()): { text: string; live: boolean } {
  const start = new Date(ev.startsAt).getTime();
  const end = new Date(ev.expiresAt).getTime();
  if (now >= end) return { text: 'Ended', live: false };
  if (now >= start) return { text: 'Happening now', live: true };
  const m = Math.max(1, Math.round((start - now) / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  return { text: `Starts in ${d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${mm}m` : `${mm}m`}`, live: false };
}

export function useCountdown(ev: Pick<EventItem, 'startsAt' | 'expiresAt'>) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);
  return countdown(ev, now);
}

type Panel = 'about' | 'where' | 'contact';

interface Props {
  event: EventItem;
  imageUrl: string | null;
  categoryName?: string;
  when: string;
  info: GoingInfo;
  saved: boolean;
  status: string;
  busy: boolean;
  askWho: boolean;
  mapUrl?: string;
  links: DetailLink[];
  onClose: () => void;
  onGoing: () => void;
  onSave: () => void;
  onShare: () => void;
  onDismissAsk: () => void;
}

/** One event, full screen, over the whole page. About, Where and Contact swap in place so nothing needs scrolling. */
export function EventView({ event, imageUrl, categoryName, when, info, saved, status, busy, askWho, mapUrl, links, onClose, onGoing, onSave, onShare, onDismissAsk }: Props) {
  const [panel, setPanel] = useState<Panel>(event.description ? 'about' : 'where');
  const cd = useCountdown(event);
  useEffect(() => {
    window.history.pushState({ ev: true }, '');
    const pop = () => onClose();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') window.history.back(); };
    window.addEventListener('popstate', pop);
    document.addEventListener('keydown', key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('popstate', pop); document.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [onClose]);
  const line = goingLine(info);
  const hasContact = links.length > 0 || !!event.contactName;
  const tabs: [Panel, string][] = [...(event.description ? ([['about', 'About']] as [Panel, string][]) : []), ['where', 'When and where'], ...(hasContact ? ([['contact', 'Contact']] as [Panel, string][]) : [])];

  return createPortal(
    <div className="evv" role="dialog" aria-modal="true" aria-label={event.name}>
      <div className="evv__hero">
        {imageUrl ? (<><img src={imageUrl} alt="" className="ev-bg" decoding="async" /><img src={imageUrl} alt="" className="ev-fit" decoding="async" /></>) : <CardArt />}
        <button type="button" className="evv__close" aria-label="Close" onClick={() => window.history.back()}>×</button>
        <span className={`evv__count${cd.live ? ' evv__count--live' : ''}`}>{cd.text}</span>
      </div>
      <div className="evv__sheet">
        {categoryName && <span className="badge">{categoryName}</span>}
        <h2 className="evv__title">{event.name}</h2>
        <p className="evv__when">{when}</p>
        {line && <p className="evv__going">{line}</p>}
        <div className="evv__actions">
          <button type="button" className={`evv__go${info.mine ? ' evv__go--on' : ''}`} aria-pressed={info.mine} disabled={busy} onClick={onGoing}>{info.mine ? "You're going ✓" : "I'm going"}</button>
          <button type="button" className={`evv__icon${saved ? ' evv__icon--on' : ''}`} aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save'} onClick={onSave}><HeartIcon filled={saved} /></button>
          <button type="button" className="evv__icon" aria-label="Share" onClick={onShare}><ShareIcon /></button>
        </div>
        {status && <p className="evv__status" role="status">{status}</p>}
        {askWho && (
          <div className="evv__ask">
            <strong>Who would you go with?</strong>
            <span>Send them the card so they can come too.</span>
            <div><button type="button" className="evv__go" onClick={onShare}>Share the card</button><button type="button" className="link-button" onClick={onDismissAsk}>Not now</button></div>
          </div>
        )}
        {tabs.length > 1 && (
          <div className="evv__tabs" role="tablist">
            {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={panel === k} onClick={() => setPanel(k)}>{l}</button>)}
          </div>
        )}
        <div className="evv__panel">
          {panel === 'about' && <p className="evv__text">{event.description}</p>}
          {panel === 'where' && (
            <>
              <p className="evv__text"><strong>When.</strong> {when}</p>
              {event.locationText && <p className="evv__text"><strong>Where.</strong> {event.locationText}</p>}
              <div className="evv__cal" role="group" aria-label="Add to my calendar">
                <a className="btn btn--primary" href={googleCalendarUrl(event, `https://snacktic.com`)} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
                <button type="button" className="btn btn--secondary" onClick={() => downloadIcs(event, 'https://snacktic.com')}>Other calendar (.ics)</button>
              </div>
              {mapUrl && <a className="btn btn--secondary" href={mapUrl} target="_blank" rel="noopener noreferrer">Open in Google Maps</a>}
            </>
          )}
          {panel === 'contact' && (
            <>
              {event.contactName && <p className="evv__text">Contact {event.contactName}</p>}
              <div className="detail__buttons">
                {links.map((l, i) => <a key={i} className={`btn ${l.primary ? 'btn--primary' : 'btn--secondary'}`} href={l.href} onClick={l.onClick} {...(l.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{l.label}</a>)}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
