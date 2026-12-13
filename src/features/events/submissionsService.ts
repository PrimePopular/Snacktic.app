/** Events sent in by students. They wait for an admin; only approved ones reach the public events list. */
import { supabase } from '../../services/database';

export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface EventSubmission {
  id: string;
  userId: string;
  /** Only filled for admins (the student's own name is not needed on their own page). */
  username: string;
  name: string;
  description: string;
  categoryId: number | null;
  startsAt: string;
  expiresAt: string;
  locationText: string;
  contactName: string;
  contactPhone: string;
  contactLink: string;
  status: SubmissionStatus;
  rejectReason: string;
  imagePath: string | null;
  points: number;
  createdAt: string;
}

export interface SubmissionInput {
  name: string;
  description: string;
  categoryId: number | null;
  /** ISO times. */
  startsAt: string;
  expiresAt: string;
  locationText: string;
  contactName: string;
  contactPhone: string;
  contactLink: string;
  imagePath: string;
}

interface Row {
  id: string; user_id: string; name: string; description: string; category_id: number | null; starts_at: string; expires_at: string;
  location_text: string; contact_name: string; contact_phone: string; contact_link: string; status: SubmissionStatus; reject_reason: string; image_path: string | null; points: number; created_at: string;
}

const COLUMNS = 'id, user_id, name, description, category_id, starts_at, expires_at, location_text, contact_name, contact_phone, contact_link, status, reject_reason, image_path, points, created_at';

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

function fromRow(r: Row, username = ''): EventSubmission {
  return {
    id: r.id, userId: r.user_id, username, name: r.name, description: r.description, categoryId: r.category_id, startsAt: r.starts_at, expiresAt: r.expires_at,
    locationText: r.location_text, contactName: r.contact_name, contactPhone: r.contact_phone, contactLink: r.contact_link, status: r.status, rejectReason: r.reject_reason, imagePath: r.image_path, points: r.points ?? 0, createdAt: r.created_at,
  };
}

/** The signed-in student's own submissions, newest first (the database only returns their own). */
export async function listMySubmissions(userId: string): Promise<EventSubmission[]> {
  const { data, error } = await client().from('event_submissions').select(COLUMNS).eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((r) => fromRow(r));
}

export async function submitEvent(input: SubmissionInput): Promise<void> {
  const { error } = await client().rpc('submit_event', {
    p_name: input.name, p_description: input.description, p_category_id: input.categoryId, p_starts_at: input.startsAt, p_expires_at: input.expiresAt,
    p_location: input.locationText, p_contact_name: input.contactName, p_contact_phone: input.contactPhone, p_contact_link: input.contactLink, p_image_path: input.imagePath,
  });
  if (error) throw new Error(error.message);
}

/** Students cannot edit a sent event, only take it back. */
export async function deleteMySubmission(id: string): Promise<void> {
  const { error } = await client().rpc('delete_my_event_submission', { p_id: id });
  if (error) throw new Error(error.message);
}

/** Admin: every submission with the name of who sent it. */
export async function listAllSubmissions(): Promise<EventSubmission[]> {
  const { data, error } = await client().from('event_submissions').select(COLUMNS).order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Row[];
  const ids = Array.from(new Set(rows.map((r) => r.user_id)));
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: profiles } = await client().from('profiles').select('id, username').in('id', ids);
    for (const p of (profiles ?? []) as { id: string; username: string }[]) names.set(p.id, p.username);
  }
  return rows.map((r) => fromRow(r, names.get(r.user_id) ?? 'unknown'));
}

/** Approving can set the right type and the Crumb Points for reading; rejecting can carry a reason for the student. */
export async function reviewSubmission(id: string, approve: boolean, opts: { reason?: string; categoryId?: number | null; points?: number } = {}): Promise<void> {
  const { error } = await client().rpc('admin_review_event', { p_id: id, p_approve: approve, p_reason: opts.reason?.trim() || null, p_category_id: opts.categoryId ?? null, p_points: opts.points ?? 0 });
  if (error) throw new Error(error.message);
}
