/** Schools: which school a student studies at, and the list the owner keeps. See supabase/106_schools.sql. */
import { supabase } from '../../services/database';

export interface School { id: string; name: string; active: boolean }
export interface OwnerSchool extends School { students: number; places: number }

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

export async function listSchools(): Promise<School[]> {
  const { data, error } = await client().from('schools').select('id, name, active').eq('active', true).order('name');
  if (error) return [];
  return (data ?? []) as School[];
}

let mine: Promise<string | null> | null = null;
/** The signed-in student's school, or null (also for guests). Remembered until it changes. */
export function getMySchoolId(): Promise<string | null> {
  if (!mine) {
    mine = (async () => {
      if (!supabase) return null;
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { mine = null; return null; }
      const { data, error } = await supabase.rpc('my_school');
      if (error) { mine = null; return null; }
      return (data as string | null) ?? null;
    })();
  }
  return mine;
}
export async function setMySchool(id: string | null): Promise<void> {
  const { error } = await client().rpc('set_my_school', { p_school: id });
  if (error) throw new Error(error.message);
  mine = Promise.resolve(id);
}

export async function ownerSchools(): Promise<OwnerSchool[]> {
  const { data, error } = await client().rpc('owner_schools');
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; name: string; active: boolean; students: number; places: number }[]).map((r) => ({ ...r, students: Number(r.students), places: Number(r.places) }));
}
export async function ownerSaveSchool(id: string | null, name: string, active: boolean): Promise<void> {
  const { error } = await client().rpc('owner_save_school', { p_id: id, p_name: name, p_active: active });
  if (error) throw new Error(error.message);
}
