/** Anonymous nights. Posts never carry the account; see supabase/054_anonymous_nights.sql for how the privacy works. */
import { useEffect, useState } from 'react';
import { supabase } from '../../services/database';

export interface AnonPost { id: string; body: string; views: number; createdAt: string; reported: boolean }
export interface AnonStatus { enabled: boolean; open: boolean }
export interface AdminAnonPost { id: string; body: string; views: number; createdAt: string; status: 'live' | 'hidden'; reports: number; secretId: string | null }
export interface AnonLink { secretId: string; username: string; lastSeen: string; posts: number }

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}
async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function getAnonStatus(): Promise<AnonStatus> {
  if (!supabase) return { enabled: false, open: false };
  try {
    const s = await call<AnonStatus>('anon_status');
    return { enabled: !!s.enabled, open: !!s.open };
  } catch {
    return { enabled: false, open: false };
  }
}

let cached: { at: number; status: AnonStatus } | null = null;
/** Whether anonymous night is open right now. Checked at most every 5 minutes. */
export function useAnonStatus(active = true): AnonStatus {
  const [status, setStatus] = useState<AnonStatus>(cached?.status ?? { enabled: false, open: false });
  useEffect(() => {
    if (!active) return;
    if (cached && Date.now() - cached.at < 5 * 60_000) return;
    let alive = true;
    void getAnonStatus().then((s) => {
      cached = { at: Date.now(), status: s };
      if (alive) setStatus(s);
    });
    return () => {
      alive = false;
    };
  }, [active]);
  return status;
}

interface FeedRow { id: string; body: string; views: number; created_at: string; reported: boolean }
export async function listAnonFeed(before?: string): Promise<AnonPost[]> {
  const rows = await call<FeedRow[]>('anon_feed', { p_limit: 30, p_before: before ?? null });
  return (rows ?? []).map((r) => ({ id: r.id, body: r.body, views: r.views, createdAt: r.created_at, reported: r.reported }));
}
export async function postAnon(body: string): Promise<void> {
  await call('post_anonymous', { p_body: body });
}
export async function reportAnon(id: string): Promise<void> {
  await call('anon_report', { p_post: id });
}
export async function recordAnonViews(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await call('anon_record_views', { p_ids: ids });
  } catch {
    /* a missed view is harmless */
  }
}

interface AdminRow { id: string; body: string; views: number; created_at: string; status: 'live' | 'hidden'; reports: number; secret_id: string | null }
export async function adminListAnon(): Promise<AdminAnonPost[]> {
  const rows = await call<AdminRow[]>('admin_anon_list', { p_limit: 150 });
  return (rows ?? []).map((r) => ({ id: r.id, body: r.body, views: r.views, createdAt: r.created_at, status: r.status, reports: Number(r.reports), secretId: r.secret_id }));
}
export const adminDeleteAnon = (id: string) => call<void>('admin_anon_delete', { p_id: id });
export const adminSetAnonStatus = (id: string, status: 'live' | 'hidden') => call<void>('admin_anon_set_status', { p_id: id, p_status: status });

interface LinkRow { secret_id: string; username: string; last_seen: string; posts: number }
/** Owner only. */
export async function ownerAnonLinks(): Promise<AnonLink[]> {
  const rows = await call<LinkRow[]>('owner_anon_links');
  return (rows ?? []).map((r) => ({ secretId: r.secret_id, username: r.username, lastSeen: r.last_seen, posts: Number(r.posts) }));
}
/** Owner only. Returns how many people were notified. */
export const ownerAnonAnnounce = () => call<number>('owner_anon_announce');

/** Owner only: the on/off switch and the "open now" override (used to test outside Friday night). */
export async function setAnonSetting(key: 'anon_enabled' | 'anon_force_open', on: boolean): Promise<void> {
  const { error } = await client().from('app_settings').upsert({ key, value: on ? '1' : '0' }, { onConflict: 'key' });
  if (error) throw new Error(error.message);
  cached = null;
}
export async function getAnonSettings(): Promise<{ enabled: boolean; forceOpen: boolean }> {
  const { data } = await client().from('app_settings').select('key, value').in('key', ['anon_enabled', 'anon_force_open']);
  const map = new Map<string, string>(((data ?? []) as { key: string; value: string }[]).map((r): [string, string] => [r.key, r.value]));
  return { enabled: (map.get('anon_enabled') ?? '1') === '1', forceOpen: (map.get('anon_force_open') ?? '0') === '1' };
}
