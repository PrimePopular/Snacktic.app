/** In-app messages for the signed-in student. Created only by trusted database functions. */
import { supabase } from '../../services/database';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}

interface Row {
  id: string;
  title: string;
  body: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

export async function listNotifications(limit = 20): Promise<AppNotification[]> {
  const { data, error } = await client()
    .from('notifications')
    .select('id, title, body, link, is_read, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((r) => ({ id: r.id, title: r.title, body: r.body, link: r.link, read: r.is_read, createdAt: r.created_at }));
}

export async function markAllRead(): Promise<void> {
  const { error } = await client().rpc('mark_notifications_read');
  if (error) throw new Error(error.message);
}

/** Asks the database to remind this student about saved events starting within 2 days (once each). */
export async function remindSavedEvents(): Promise<void> {
  try {
    const ids: string[] = [];
    const raw = localStorage.getItem('snacktic.saved');
    const list: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(list)) for (const k of list) if (typeof k === 'string' && k.startsWith('event:')) ids.push(k.slice(6));
    if (ids.length === 0) return;
    await client().rpc('remind_saved_events', { p_ids: ids.slice(0, 200) });
  } catch {
    /* reminders are best effort */
  }
}
