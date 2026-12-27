import { supabase } from '../../services/database';

export interface PersonRow { userId: string; username: string; avatarUrl: string | null; connected: boolean }
interface Raw { user_id: string; username: string; avatar_url: string | null; connected?: boolean }

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Not connected.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
const toRow = (r: Raw, connected: boolean): PersonRow => ({ userId: r.user_id, username: r.username, avatarUrl: r.avatar_url, connected: r.connected ?? connected });

/** People you have done something with (played Play Together, or went to an event from a link). Only you can see this list. */
export async function listConnections(): Promise<PersonRow[]> { return ((await rpc<Raw[]>('my_connections')) ?? []).map((r) => toRow(r, true)); }
/** Search by nickname. Connected people come first. Never returns emails. */
export async function searchPeople(q: string): Promise<PersonRow[]> { return ((await rpc<Raw[]>('search_people', { p_q: q })) ?? []).map((r) => toRow(r, false)); }

export const getSearchHidden = async (): Promise<boolean> => { try { return Boolean(await rpc<boolean>('my_search_hidden')); } catch { return false; } };
export const setSearchHidden = (hidden: boolean) => rpc<void>('set_search_hidden', { p_hidden: hidden });
