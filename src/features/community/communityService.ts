/** Community links (WhatsApp community, Instagram, TikTok...). Students read the active ones; only the owner changes them. */
import { supabase } from '../../services/database';

export interface CommunityLink {
  id: string;
  name: string;
  url: string;
  note: string;
  sort: number;
  active: boolean;
}

interface Row { id: string; name: string; url: string; note: string; sort: number; active: boolean }

function client() {
  if (!supabase) throw new Error('The app is not connected to its database yet.');
  return supabase;
}

const map = (r: Row): CommunityLink => ({ id: r.id, name: r.name, url: r.url, note: r.note ?? '', sort: r.sort, active: r.active });

/** Active links for the About page. Returns an empty list (never throws) when the database is not set up yet. */
export async function listCommunityLinks(): Promise<CommunityLink[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('community_links').select('id, name, url, note, sort, active').eq('active', true).order('sort').order('created_at');
  if (error) return [];
  return ((data ?? []) as Row[]).map(map);
}

/** Every link, for the admin page. */
export async function listAllCommunityLinks(): Promise<CommunityLink[]> {
  const { data, error } = await client().from('community_links').select('id, name, url, note, sort, active').order('sort').order('created_at');
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map(map);
}

export type CommunityInput = Pick<CommunityLink, 'name' | 'url' | 'note' | 'sort' | 'active'>;

export async function saveCommunityLink(id: string | null, input: CommunityInput): Promise<void> {
  const url = input.url.trim();
  if (!/^https:\/\//i.test(url)) throw new Error('The address must start with https://');
  const row = { name: input.name.trim(), url, note: input.note.trim(), sort: input.sort, active: input.active };
  if (!row.name) throw new Error('Give it a name, like "WhatsApp community".');
  const q = id ? client().from('community_links').update(row).eq('id', id) : client().from('community_links').insert(row);
  const { error } = await q;
  if (error) throw new Error(error.message);
}

export async function deleteCommunityLink(id: string): Promise<void> {
  const { error } = await client().from('community_links').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
