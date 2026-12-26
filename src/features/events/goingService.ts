/** "I'm going" for events: who is going, my own answer, and the events a person is going to (shown on their profile). */
import { supabase } from '../../services/database';
import { eventFromRow } from './eventsService';
import type { EventItem } from './events.types';

export interface GoingInfo { count: number; mine: boolean; names: string[]; friends: string[] }

interface InfoRow { event_id: string; going_count: number; i_going: boolean; names: string[] | null; friends: string[] | null }

const LINK_KEY = 'snacktic.evlink';
/** An event link someone sent (?ev=...&ref=...): remembered for this visit so Going can connect the two people. */
export function rememberEventLink(): { ev: string; ref: string } | null {
  try {
    const q = new URLSearchParams(window.location.search);
    const ev = q.get('ev'); const ref = q.get('ref');
    if (ev && /^[0-9a-f-]{36}$/i.test(ev)) {
      localStorage.setItem(LINK_KEY, JSON.stringify({ ev, ref: ref && /^[0-9a-f-]{36}$/i.test(ref) ? ref : '' }));
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    }
    return JSON.parse(localStorage.getItem(LINK_KEY) ?? 'null') as { ev: string; ref: string } | null;
  } catch { return null; }
}
export const linkedEvent = (): { ev: string; ref: string } | null => { try { return JSON.parse(localStorage.getItem(LINK_KEY) ?? 'null') as { ev: string; ref: string } | null; } catch { return null; } };
export const eventShareLink = (eventId: string, myId?: string) => `${window.location.origin}/?ev=${eventId}${myId ? `&ref=${myId}` : ''}`;

// Cards ask one by one; this gathers the asks of one moment into a single call.
let waiting: Map<string, ((i: GoingInfo) => void)[]> | null = null;

export function getGoingInfo(id: string): Promise<GoingInfo> {
  const none: GoingInfo = { count: 0, mine: false, names: [], friends: [] };
  if (!supabase) return Promise.resolve(none);
  return new Promise((resolve) => {
    if (!waiting) {
      const batch = new Map<string, ((i: GoingInfo) => void)[]>();
      waiting = batch;
      window.setTimeout(() => {
        waiting = null;
        const ids = [...batch.keys()];
        void Promise.resolve(supabase!.rpc('event_going_info', { p_ids: ids })).then(({ data, error }) => {
          const rows = error ? [] : ((data ?? []) as InfoRow[]);
          for (const [eid, cbs] of batch) {
            const r = rows.find((x) => x.event_id === eid);
            const info = r ? { count: r.going_count, mine: r.i_going, names: r.names ?? [], friends: r.friends ?? [] } : none;
            cbs.forEach((cb) => cb(info));
          }
        }, () => batch.forEach((cbs) => cbs.forEach((cb) => cb(none))));
      }, 40);
    }
    const list = waiting.get(id) ?? [];
    list.push(resolve);
    waiting.set(id, list);
  });
}

export async function setGoing(eventId: string, going: boolean): Promise<void> {
  if (!supabase) throw new Error('The database is not connected yet.');
  const link = linkedEvent();
  const { error } = await supabase.rpc('event_set_going', { p_event: eventId, p_going: going, ...(going && link && link.ev === eventId && link.ref ? { p_ref: link.ref } : {}) });
  if (error) throw new Error(/sign in/i.test(error.message) ? 'Create a free account to say you are going.' : error.message);
}

/** The events a person is going to, soonest first. */
export async function listGoingEvents(userId: string): Promise<EventItem[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('event_going_for', { p_user: userId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Parameters<typeof eventFromRow>[0][]).map(eventFromRow);
}

/** "Chioma, Ade and 12 others are going", or "You are going". */
export function goingLine(info: GoingInfo): string {
  if ((info.friends?.length ?? 0) > 0) return `${info.friends.slice(0, 2).join(' and ')} ${info.friends.length > 1 ? 'are' : 'is'} going. You are connected.`;
  const others = info.count - (info.mine ? 1 : 0);
  const names = info.names.slice(0, 2);
  if (info.mine && others <= 0) return 'You are going';
  if (others <= 0) return '';
  const rest = others - names.length;
  const who = names.length === 0 ? `${others} ${others === 1 ? 'person' : 'people'}` : rest > 0 ? `${names.join(', ')} and ${rest} ${rest === 1 ? 'other' : 'others'}` : names.join(' and ');
  return info.mine ? `You, ${who} ${others === 1 && names.length === 1 ? 'is' : 'are'} going`.replace('You, ', 'You and ') : `${who} ${others === 1 && names.length <= 1 ? 'is' : 'are'} going`;
}
