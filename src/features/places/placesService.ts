/**
 * Places: things to try (food spots, hangouts, trips). Written by admins, read by everyone.
 * The database (Row Level Security) decides who may do what, not this file.
 */
import { supabase } from '../../services/database';
import { cached } from '../../services/offlineCache';
import { removePicture } from '../../services/pictures';
import { getMySchoolId } from '../schools/schoolsService';
import type { Place, PlaceInput } from './places.types';

const COLUMNS = 'id, name, description, category_id, address, image_path, link, phone, latitude, longitude, published, created_at, school_id';

interface Row {
  id: string;
  name: string;
  description: string;
  category_id: number | null;
  address: string;
  image_path: string | null;
  link: string;
  phone: string;
  latitude: number | null;
  longitude: number | null;
  published: boolean;
  created_at: string;
  school_id?: string | null;
}

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

const fromRow = (r: Row): Place => ({
  id: r.id,
  name: r.name,
  description: r.description,
  categoryId: r.category_id,
  address: r.address,
  imagePath: r.image_path,
  link: r.link,
  phone: r.phone,
  latitude: r.latitude,
  longitude: r.longitude,
  published: r.published,
  createdAt: r.created_at,
  schoolId: r.school_id ?? null,
});

const toRow = (i: PlaceInput) => ({
  name: i.name.trim(),
  description: i.description.trim(),
  category_id: i.categoryId,
  address: i.address.trim(),
  image_path: i.imagePath,
  link: i.link.trim(),
  phone: i.phone.trim(),
  latitude: i.latitude,
  longitude: i.longitude,
  published: i.published,
  school_id: i.schoolId ?? null,
});

/** Admin view: everything, including hidden places. */
export async function listAllPlaces(): Promise<Place[]> {
  const { data, error } = await client().from('places').select(COLUMNS).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map(fromRow);
}

/** Student view: published places, newest first. */
export async function listLivePlaces(): Promise<Place[]> {
  const rows = await cached('places', async () => {
    const { data, error } = await client()
      .from('places')
      .select(COLUMNS)
      .eq('published', true)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as Row[];
  });
  // Places of the student's own school, plus general Enugu places (no school). No school picked, or a guest: general places only.
  const school = await getMySchoolId();
  const ranks = await placeRanks();
  // Most used first (opened, called, directions); places nobody has used yet stay newest first.
  return rows.map(fromRow).filter((p) => p.schoolId === null || p.schoolId === school)
    .map((p, i) => ({ p, i, r: ranks.get(p.id) ?? 0 })).sort((a, b) => b.r - a.r || a.i - b.i).map((x) => x.p);
}

export async function createPlace(input: PlaceInput): Promise<void> {
  const { error } = await client().from('places').insert(toRow(input));
  if (error) throw new Error(error.message);
}

export async function updatePlace(id: string, input: PlaceInput): Promise<void> {
  const { error } = await client().from('places').update(toRow(input)).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function setPlacePublished(id: string, published: boolean): Promise<void> {
  const { error } = await client().from('places').update({ published }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deletePlace(place: Place): Promise<void> {
  const { error } = await client().from('places').delete().eq('id', place.id);
  if (error) throw new Error(error.message);
  if (place.imagePath) await removePicture(place.imagePath);
}

let rankCache: { at: number; map: Map<string, number> } | null = null;
async function placeRanks(): Promise<Map<string, number>> {
  if (rankCache && Date.now() - rankCache.at < 10 * 60_000) return rankCache.map;
  const map = new Map<string, number>();
  try {
    const { data } = await client().rpc('place_ranks');
    for (const r of (data ?? []) as { place_id: string; score: number }[]) map.set(r.place_id, r.score);
  } catch { /* no ranking yet: newest first */ }
  rankCache = { at: Date.now(), map };
  return map;
}
/** Tells the server a student used this place, so the most-used places come first for everyone. */
export function placeHit(id: string): void {
  void Promise.resolve(client().rpc('place_hit', { p_place: id })).then(() => undefined, () => undefined);
}
