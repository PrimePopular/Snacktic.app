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
  await uploadThumbnail(file, path);
  return path;
}

/**
 * Cards in lists show a small copy of each picture (about 30 KB) stored next to the real one under t/.
 * The full picture is only downloaded when someone opens it. Best effort: without a small copy the card uses the full picture.
 */
const THUMB_SIDE = 480;
const THUMB_BYTES = 40_000;
async function uploadThumbnail(file: File, path: string): Promise<void> {
  try {
    const { blob } = await resizeImage(file, THUMB_SIDE, THUMB_BYTES);
    await client().storage.from(BUCKET).upload(`t/${path}`, blob, { contentType: blob.type, cacheControl: '31536000', upsert: true });
  } catch (error) {
    console.error('[pictures] could not make a small copy', error);
  }
}

const NO_THUMB_KEY = 'snacktic.noThumb';
function readMissing(): string[] {
  try { return JSON.parse(localStorage.getItem(NO_THUMB_KEY) || '[]') as string[]; } catch { return []; }
}
/** Remember on this phone that a picture has no small copy, so it is not asked for again. */
export function noteMissingThumb(path: string): void {
  try {
    const list = readMissing();
    if (!list.includes(path)) localStorage.setItem(NO_THUMB_KEY, JSON.stringify([...list, path].slice(-400)));
  } catch { /* private mode */ }
}
/** The small copy of a picture, or the picture itself when there is none (or it can not have one). */
export function thumbUrl(path: string): string {
  if (/^(t|feedback)\//.test(path) || readMissing().includes(path)) return pictureUrl(path);
  return pictureUrl(`t/${path}`);
}

/** Admin: makes small copies of pictures uploaded before small copies existed. Safe to run again. */
export async function backfillThumbnails(onProgress: (done: number, total: number) => void): Promise<{ made: number; failed: number }> {
  const store = client().storage.from(BUCKET);
  const names = async (folder: string): Promise<string[]> => {
    const out: string[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await store.list(folder, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) break;
      for (const o of data) if (o.id && /\.(webp|jpe?g|png)$/i.test(o.name)) out.push(folder ? `${folder}/${o.name}` : o.name);
      if (data.length < 100) break;
    }
    return out;
  };
  const originals = [...(await names('')), ...(await names('submissions'))];
  const have = new Set([...(await names('t')), ...(await names('t/submissions'))].map((n) => n.slice(2)));
  const todo = originals.filter((n) => !have.has(n));
  let made = 0;
  let failed = 0;
  onProgress(0, todo.length);
  for (const name of todo) {
    try {
      const res = await fetch(pictureUrl(name));
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      await uploadThumbnail(new File([blob], name.split('/').pop() ?? 'p', { type: blob.type }), name);
      made += 1;
    } catch {
      failed += 1;
    }
    onProgress(made + failed, todo.length);
  }
  return { made, failed };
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
