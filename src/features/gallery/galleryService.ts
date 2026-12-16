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
  badgeEmoji: string;
  badgeColor: string;
  active: boolean;
  /** How far this student has got (0 = not started). */
  levelReached: number;
  completed: boolean;
}

interface GameRow { id: string; title: string; summary: string; file: string; levels: number; difficulty: 'easy' | 'medium' | 'hard'; completion_points: number; badge_name: string; badge_emoji: string; badge_color: string; active: boolean }
interface ProgressRow { game_id: string; level_reached: number; completed_at: string | null }

function client() {
  if (!supabase) throw new Error('The app is not connected to its database yet.');
  return supabase;
}

/** Games for the gallery (only active ones for students; the owner also sees switched-off ones when `all` is set). */
export async function listGalleryGames(all = false): Promise<GalleryGame[]> {
  if (!supabase) return [];
  const db = supabase;
  let query = db.from('gallery_games').select('id, title, summary, file, levels, difficulty, completion_points, badge_name, badge_emoji, badge_color, active').order('sort_order').order('created_at');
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
    badgeEmoji: g.badge_emoji ?? '🏅',
    badgeColor: g.badge_color ?? '#f28c28',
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

export type GalleryInput = Pick<GalleryGame, 'id' | 'title' | 'summary' | 'file' | 'levels' | 'difficulty' | 'completionPoints' | 'badgeName' | 'badgeEmoji' | 'badgeColor' | 'active'>;

export const saveGalleryGame = (g: GalleryInput) =>
  rpc('admin_gallery_save', { p_id: g.id, p_title: g.title, p_summary: g.summary, p_file: g.file, p_levels: g.levels, p_difficulty: g.difficulty, p_points: g.completionPoints, p_badge: g.badgeName, p_active: g.active, p_badge_emoji: g.badgeEmoji, p_badge_color: g.badgeColor });
export const setGalleryActive = (id: string, active: boolean) => rpc('admin_gallery_set_active', { p_id: id, p_active: active });
export const deleteGalleryGame = (id: string) => rpc('admin_gallery_delete', { p_id: id });
export const resetMyGalleryProgress = (id: string) => rpc('admin_gallery_reset_mine', { p_id: id });
export const addGalleryTestGame = () => rpc('admin_gallery_add_test', {});

export interface Badge { gameId: string; gameTitle: string; name: string; emoji: string; color: string; earnedAt: string }

/** Badges this student has earned (empty until SQL 059 is run). */
export async function listMyBadges(): Promise<Badge[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('my_badges');
  if (error || !Array.isArray(data)) return [];
  return (data as { game_id: string; game_title: string; badge_name: string; badge_emoji: string; badge_color: string; earned_at: string }[]).map((b) => ({
    gameId: b.game_id, gameTitle: b.game_title, name: b.badge_name, emoji: b.badge_emoji, color: b.badge_color, earnedAt: b.earned_at,
  }));
}
