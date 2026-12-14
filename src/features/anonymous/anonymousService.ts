/** Anonymous nights. Posts never carry the account; see supabase/054_anonymous_nights.sql for how the privacy works. */
import { useEffect, useState } from 'react';
import { supabase } from '../../services/database';

export interface AnonPost { id: string; body: string; views: number; createdAt: string; reported: boolean; penName: string | null }
export interface AnonStatus { enabled: boolean; open: boolean }
export interface AdminAnonPost {
  id: string; body: string; views: number; shownViews: number; createdAt: string; status: 'live' | 'hidden'; reports: number;
  secretId: string | null; penName: string | null; boostTotal: number; boostDays: number;
}
export interface AnonLink { secretId: string; username: string; penName: string | null; lastSeen: string; posts: number }
export interface SharedDevice { code: string; usernames: string[]; lastSeen: string }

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
/** Whether anonymous night is open right now. Checked at most once a minute. */
export function useAnonStatus(active = true): AnonStatus {
  const [status, setStatus] = useState<AnonStatus>(cached?.status ?? { enabled: false, open: false });
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const check = () => {
      if (cached && Date.now() - cached.at < 60_000) return;
      void getAnonStatus().then((s) => {
        cached = { at: Date.now(), status: s };
        if (alive) setStatus(s);
      });
    };
    check();
    // Check again when the app comes back to the screen, and every minute while it stays open.
    const timer = window.setInterval(check, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active]);
  return status;
}

interface FeedRow { id: string; body: string; views: number; created_at: string; reported: boolean; pen_name: string | null }
export async function listAnonFeed(before?: string): Promise<AnonPost[]> {
  const rows = await call<FeedRow[]>('anon_feed', { p_limit: 30, p_before: before ?? null });
  return (rows ?? []).map((r) => ({ id: r.id, body: r.body, views: r.views, createdAt: r.created_at, reported: r.reported, penName: r.pen_name }));
}
/** Returns the new post's id. `penName` is optional; the first one a person uses becomes theirs for good. */
export async function postAnon(body: string, penName: string | null): Promise<string> {
  return call<string>('post_anonymous', { p_body: body, p_pen_name: penName });
}
export async function getMyPenName(): Promise<string | null> {
  try {
    return (await call<string | null>('anon_my_pen_name')) ?? null;
  } catch {
    return null;
  }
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

interface AdminRow {
  id: string; body: string; views: number; created_at: string; status: 'live' | 'hidden'; reports: number; secret_id: string | null;
  pen_name: string | null; boost_total: number; boost_days: number; shown_views: number;
}
export async function adminListAnon(): Promise<AdminAnonPost[]> {
  const rows = await call<AdminRow[]>('admin_anon_list', { p_limit: 150 });
  return (rows ?? []).map((r) => ({ id: r.id, body: r.body, views: r.views, shownViews: r.shown_views, createdAt: r.created_at, status: r.status, reports: Number(r.reports), secretId: r.secret_id, penName: r.pen_name, boostTotal: r.boost_total, boostDays: Number(r.boost_days) }));
}
export const adminDeleteAnon = (id: string) => call<void>('admin_anon_delete', { p_id: id });
export const adminSetAnonStatus = (id: string, status: 'live' | 'hidden') => call<void>('admin_anon_set_status', { p_id: id, p_status: status });

interface LinkRow { secret_id: string; username: string; pen_name: string | null; last_seen: string; posts: number }
/** Owner only. */
export async function ownerAnonLinks(): Promise<AnonLink[]> {
  const rows = await call<LinkRow[]>('owner_anon_links');
  return (rows ?? []).map((r) => ({ secretId: r.secret_id, username: r.username, penName: r.pen_name, lastSeen: r.last_seen, posts: Number(r.posts) }));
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

/** Owner only: give a post extra views that appear slowly over some days. 0 removes the boost. */
export const ownerAnonBoost = (id: string, total: number, days: number) => call<void>('owner_anon_boost', { p_id: id, p_total: total, p_days: days });

/** Owner only: phones that more than one account has used. */
export async function ownerSharedDevices(): Promise<SharedDevice[]> {
  const rows = await call<{ device_code: string; usernames: string[]; last_seen: string }[]>('owner_shared_devices');
  return (rows ?? []).map((r) => ({ code: r.device_code, usernames: r.usernames, lastSeen: r.last_seen }));
}

const DEVICE_KEY = 'snacktic.deviceId';
/** A random code kept on this phone's browser. It is sent when someone signs in, so the owner can spot one phone with many accounts. */
export async function touchDevice(): Promise<void> {
  if (!supabase) return;
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    await supabase.rpc('touch_device', { p_device: id });
  } catch {
    /* best effort only */
  }
}
