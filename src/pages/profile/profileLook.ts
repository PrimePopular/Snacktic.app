import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../services/database';

/** The banner colours a person can pick. Keys are stored in the database; the gradients live here. */
export const BANNERS: { key: string; name: string; css: string }[] = [
  { key: 'sunrise', name: 'Sunrise', css: 'linear-gradient(135deg, #ffb347, #ff8a3d 50%, #e96b73)' },
  { key: 'berry', name: 'Berry', css: 'linear-gradient(135deg, #f6a5ab, #e96b73 55%, #a24fd8)' },
  { key: 'grape', name: 'Grape', css: 'linear-gradient(135deg, #c9b4ff, #a24fd8 60%, #4b2a7a)' },
  { key: 'mint', name: 'Mint', css: 'linear-gradient(135deg, #d8f3b0, #7bc86c 55%, #2f9a7a)' },
  { key: 'sky', name: 'Sky', css: 'linear-gradient(135deg, #bfe6ff, #5aa9ff 55%, #3a56d4)' },
  { key: 'lemon', name: 'Lemon', css: 'linear-gradient(135deg, #fff3a8, #ffd23f 55%, #ff9f1c)' },
  { key: 'cocoa', name: 'Cocoa', css: 'linear-gradient(135deg, #8a5a44, #5a3a2e 55%, #35231f)' },
  { key: 'midnight', name: 'Midnight', css: 'linear-gradient(135deg, #3b2a6b, #1b1530 70%, #0e0a1c)' },
];

/** A stable colour for people who have not picked one yet. */
export function defaultBanner(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return BANNERS[h % BANNERS.length].key;
}
const bannerPictureUrl = (path: string): string => (supabase ? supabase.storage.from('feed').getPublicUrl(path).data.publicUrl : '');
export const isBannerPicture = (key: string | null | undefined): boolean => !!key && key.startsWith('img:');

/** A wide strip (1200 x 400) cut from the middle of the chosen picture. */
export async function bannerFromFile(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const W = 1200; const H = 400;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('This phone cannot prepare the picture.');
  const s = Math.max(W / bmp.width, H / bmp.height);
  ctx.drawImage(bmp, (W - bmp.width * s) / 2, (H - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
  for (const q of [0.82, 0.7, 0.58, 0.45]) {
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= 160_000) return blob;
  }
  throw new Error('That picture is too detailed. Try another one.');
}

/** Uploads a banner picture and returns the value to store. */
export async function uploadBanner(userId: string, file: File): Promise<string> {
  if (!supabase) throw new Error('The database is not connected yet.');
  if (!file.type.startsWith('image/')) throw new Error('Pictures only.');
  const blob = await bannerFromFile(file);
  const path = `${userId}/banner-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('feed').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return `img:${path}`;
}

export const bannerCss = (key: string | null | undefined, name: string) =>
  key && key.startsWith('anim:') ? 'linear-gradient(135deg, #1b1330, #3a1d4a)' : key && isBannerPicture(key) ? `center / cover no-repeat url("${bannerPictureUrl(key.slice(4))}")` : (BANNERS.find((b) => b.key === key) ?? BANNERS.find((b) => b.key === defaultBanner(name)) ?? BANNERS[0]).css;

export interface MyLook { bio: string; banner: string | null; avatarUrl: string | null; ready: boolean }
const EMPTY: MyLook = { bio: '', banner: null, avatarUrl: null, ready: false };
const CHANGED = 'snacktic:look-changed';

/** Reads the three look fields. Kept apart from sign-in on purpose: until supabase/076 is run this simply stays empty. */
export function useMyLook(userId: string | undefined) {
  const [look, setLook] = useState<MyLook>(EMPTY);
  const load = useCallback(async () => {
    if (!supabase || !userId) return;
    const { data, error } = await supabase.from('profiles').select('bio, banner, avatar_url').eq('id', userId).maybeSingle();
    if (error || !data) { setLook({ ...EMPTY, ready: !error }); return; }
    setLook({ bio: data.bio ?? '', banner: data.banner ?? null, avatarUrl: data.avatar_url ?? null, ready: true });
  }, [userId]);
  useEffect(() => {
    void load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [load]);
  return look;
}

const announce = () => window.dispatchEvent(new Event(CHANGED));

export async function saveLook(userId: string, patch: { bio?: string; banner?: string | null }): Promise<string | null> {
  if (!supabase) return 'The app is not connected to its database yet.';
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
  if (error && error.message.includes('profiles_banner_ok')) return 'Run supabase/089_banner_pictures.sql first.';
  if (error) return error.message.includes('column') || error.message.includes('schema') ? 'Run supabase/076_profile_look.sql first.' : error.message;
  announce();
  return null;
}

/** Shrinks the picture to a 320px square on the phone first, so uploads stay small and fast. */
async function squareJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot resize pictures.');
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 320, 320);
  return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that picture.'))), 'image/jpeg', 0.86));
}

export async function uploadAvatar(userId: string, file: File): Promise<string | null> {
  if (!supabase) return 'The app is not connected to its database yet.';
  if (!file.type.startsWith('image/')) return 'Pick a picture.';
  try {
    const blob = await squareJpeg(file);
    const path = `${userId}/avatar.jpg`;
    const up = await supabase.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
    if (up.error) return up.error.message.toLowerCase().includes('bucket') ? 'Run supabase/076_profile_look.sql first.' : up.error.message;
    const url = `${supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId);
    if (error) return error.message;
    announce();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'Could not upload that picture.';
  }
}
