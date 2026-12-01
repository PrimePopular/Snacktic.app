import { useEffect, useState } from 'react';
import { supabase } from '../../services/database';
import { removePicture, uploadPicture } from '../../services/pictures';

let cache: { at: number; map: Record<string, string> } | null = null;

/** Picture paths by game id. Empty if none are uploaded or the database update (supabase/037) has not been run. */
export async function getGameArt(force = false): Promise<Record<string, string>> {
  if (cache && !force && Date.now() - cache.at < 60_000) return cache.map;
  const map: Record<string, string> = {};
  if (supabase) {
    try {
      const { data } = await supabase.from('game_art').select('game_id, image_path');
      for (const r of (data ?? []) as { game_id: string; image_path: string }[]) map[r.game_id] = r.image_path;
    } catch {
      /* no pictures: the cards use the plain picture */
    }
  }
  cache = { at: Date.now(), map };
  return map;
}

/** For screens that show game cards. */
export function useGameArt(): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>(cache?.map ?? {});
  useEffect(() => {
    let active = true;
    void getGameArt().then((m) => active && setMap(m));
    return () => {
      active = false;
    };
  }, []);
  return map;
}

/** Admin: upload a picture for a game, replacing the old one. */
export async function saveGameArt(gameId: string, file: File, oldPath?: string): Promise<string> {
  if (!supabase) throw new Error('The database is not connected yet.');
  const path = await uploadPicture(file);
  const { error } = await supabase.from('game_art').upsert({ game_id: gameId, image_path: path, updated_at: new Date().toISOString() }, { onConflict: 'game_id' });
  if (error) {
    await removePicture(path).catch(() => undefined);
    throw new Error(error.message);
  }
  if (oldPath) await removePicture(oldPath).catch(() => undefined);
  cache = null;
  return path;
}

export async function removeGameArt(gameId: string, path: string): Promise<void> {
  if (!supabase) throw new Error('The database is not connected yet.');
  const { error } = await supabase.from('game_art').delete().eq('game_id', gameId);
  if (error) throw new Error(error.message);
  await removePicture(path).catch(() => undefined);
  cache = null;
}
