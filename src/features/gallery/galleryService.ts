/** The Game gallery: games with levels. Finish them all to earn points and a badge. The server confirms every level. */
import { supabase } from '../../services/database';

export interface GalleryGame {
  id: string;
  title: string;
  summary: string;
  file: string;
  levels: number;
  difficulty: 'easy' | 'medium' | 'hard';
  completionPoints: number;
  badgeName: string;
  active: boolean;
  /** How far this student has got (0 = not started). */
  levelReached: number;
  completed: boolean;
}

interface GameRow { id: string; title: string; summary: string; file: string; levels: number; difficulty: 'easy' | 'medium' | 'hard'; completion_points: number; badge_name: string; active: boolean }
interface ProgressRow { game_id: string; level_reached: number; completed_at: string | null }

function client() {
  if (!supabase) throw new Error('The app is not connected to its database yet.');
  return supabase;
}

/** Games for the gallery (only active ones for students; the owner also sees switched-off ones when `all` is set). */
export async function listGalleryGames(all = false): Promise<GalleryGame[]> {
  if (!supabase) return [];
  const db = supabase;
  let query = db.from('gallery_games').select('id, title, summary, file, levels, difficulty, completion_points, badge_name, active').order('sort_order').order('created_at');
  if (!all) query = query.eq('active', true);
  const { data, error } = await query;
  if (error) return []; // SQL 058 not run yet: the gallery simply stays empty.
  const { data: mine } = await db.from('gallery_progress').select('game_id, level_reached, completed_at');
  const progress = new Map<string, ProgressRow>(((mine ?? []) as ProgressRow[]).map((p): [string, ProgressRow] => [p.game_id, p]));
  return ((data ?? []) as GameRow[]).map((g) => ({
    id: g.id,
    title: g.title,
    summary: g.summary,
    file: g.file,
    levels: g.levels,
    difficulty: g.difficulty,
    completionPoints: g.completion_points,
    badgeName: g.badge_name,
    active: g.active,
    levelReached: progress.get(g.id)?.level_reached ?? 0,
    completed: Boolean(progress.get(g.id)?.completed_at),
  }));
}

export interface LevelResult { levelReached: number; completed: boolean; points: number; badge: string }

export async function reportGalleryLevel(gameId: string, level: number): Promise<LevelResult> {
  const { data, error } = await client().rpc('gallery_report_level', { p_game: gameId, p_level: level });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as { level_reached: number; completed: boolean; points: number; badge: string } | undefined;
  if (!row) throw new Error('No answer from the server');
  return { levelReached: row.level_reached, completed: row.completed, points: row.points, badge: row.badge };
}

async function rpc(name: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await client().rpc(name, args);
  if (error) throw new Error(error.message);
}

export type GalleryInput = Pick<GalleryGame, 'id' | 'title' | 'summary' | 'file' | 'levels' | 'difficulty' | 'completionPoints' | 'badgeName' | 'active'>;

export const saveGalleryGame = (g: GalleryInput) =>
  rpc('admin_gallery_save', { p_id: g.id, p_title: g.title, p_summary: g.summary, p_file: g.file, p_levels: g.levels, p_difficulty: g.difficulty, p_points: g.completionPoints, p_badge: g.badgeName, p_active: g.active });
export const setGalleryActive = (id: string, active: boolean) => rpc('admin_gallery_set_active', { p_id: id, p_active: active });
export const deleteGalleryGame = (id: string) => rpc('admin_gallery_delete', { p_id: id });
export const resetMyGalleryProgress = (id: string) => rpc('admin_gallery_reset_mine', { p_id: id });
export const addGalleryTestGame = () => rpc('admin_gallery_add_test', {});
