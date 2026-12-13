/**
 * Picture storage shared by events and announcements. Pictures are shrunk in the browser first
 * (see shared/image.ts) so free storage and data transfer last. Only admins can upload or remove;
 * anyone can view. Rules live in the database (supabase/005_events_categories_images.sql).
 */
import { resizeImage } from '../shared/image';
import { supabase } from './database';

const BUCKET = 'event-images';

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

/** Shrinks and uploads a picture. Returns the path to store on the event or announcement. */
export async function uploadPicture(file: File): Promise<string> {
  const { blob, extension } = await resizeImage(file);
  const path = `${crypto.randomUUID()}.${extension}`;
  const { error } = await client().storage.from(BUCKET).upload(path, blob, {
    contentType: blob.type,
    cacheControl: '31536000', // a picture never changes once uploaded, so browsers may keep it
  });
  if (error) throw new Error(error.message);
  return path;
}

/** Uploads a screenshot for a bug report. Shrunk first. Anyone may send one (see supabase/018). Returns the path to store. */
export async function uploadFeedbackShot(file: File): Promise<string> {
  const { blob, extension } = await resizeImage(file);
  const path = `feedback/${crypto.randomUUID()}.${extension}`;
  const { error } = await client().storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return path;
}

/** The shape event pictures are shown in (16:10), so students' pictures are cropped to it. */
export const EVENT_PICTURE_ASPECT = 16 / 10;

/** A student's event picture: cropped to the event card shape, shrunk, and stored under submissions/ (students may add only there). */
export async function uploadSubmissionPicture(file: File): Promise<string> {
  const { blob, extension } = await resizeImage(file, 1200, 200_000, EVENT_PICTURE_ASPECT);
  const path = `submissions/${crypto.randomUUID()}.${extension}`;
  const { error } = await client().storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return path;
}

/** Best effort: a leftover file is harmless, so failures are only logged. */
export async function removePicture(path: string): Promise<void> {
  try {
    const { error } = await client().storage.from(BUCKET).remove([path]);
    if (error) console.error('[pictures] could not remove', error.message);
  } catch (error) {
    console.error('[pictures] could not remove', error);
  }
}

export function pictureUrl(path: string): string {
  return supabase ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : '';
}
