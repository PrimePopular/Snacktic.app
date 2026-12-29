import type { EventItem } from './events.types';

function stamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}
function details(ev: EventItem, link: string): string {
  const d = (ev.description || '').trim();
  return `${d}${d ? '\n\n' : ''}${link}`;
}

/** A link that opens Google Calendar with the event filled in. */
export function googleCalendarUrl(ev: EventItem, link: string): string {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: ev.name, dates: `${stamp(ev.startsAt)}/${stamp(ev.expiresAt)}`, details: details(ev, link), location: ev.locationText || '' });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** Downloads an .ics file, which Apple, Outlook and the phone calendar open directly. */
export function downloadIcs(ev: EventItem, link: string): void {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Snacktic//Events//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${ev.id}@snacktic.com`, `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(ev.startsAt)}`, `DTEND:${stamp(ev.expiresAt)}`,
    `SUMMARY:${esc(ev.name)}`, `DESCRIPTION:${esc(details(ev, link))}`,
    ...(ev.locationText ? [`LOCATION:${esc(ev.locationText)}`] : []),
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.name)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${ev.name.replace(/[^\w ]+/g, '').trim().slice(0, 40) || 'event'}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** One tap: Apple devices get the calendar file, everyone else gets Google Calendar. */
export function addToCalendar(ev: EventItem, link: string): void {
  const apple = /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent);
  if (apple) downloadIcs(ev, link); else window.open(googleCalendarUrl(ev, link), '_blank', 'noopener');
}
