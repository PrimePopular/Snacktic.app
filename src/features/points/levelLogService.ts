/** The level log: which Classic levels a student cleared, and whether they did it on their own, with a booster or with an ad. */
import { supabase } from '../../services/database';

export type LevelHelp = 'none' | 'booster' | 'ad' | 'both';

const HELPS: LevelHelp[] = ['none', 'booster', 'ad', 'both'];

/** Called by a game wrapper when a level is cleared. Never throws: a logging problem must not touch the game. */
export async function logLevelPass(gameId: string, level: number, help: string, fails: number): Promise<void> {
  if (!supabase) return;
  const h = (HELPS as string[]).includes(help) ? help : 'none';
  if (!Number.isFinite(level) || level < 1) return;
  try {
    await supabase.rpc('log_level_pass', { p_game: gameId, p_level: Math.round(level), p_help: h, p_fails: Math.max(0, Math.round(fails || 0)) });
  } catch {
    /* ignore */
  }
}

export interface PlayerLevels {
  userId: string;
  username: string;
  topLevel: number;
  passed: number;
  onOwn: number;
  withBooster: number;
  withAd: number;
  withBoth: number;
  lastAt: string;
}
export interface PlayerLevel {
  level: number;
  help: LevelHelp;
  fails: number;
  passedAt: string;
}
export interface LevelDifficulty {
  level: number;
  players: number;
  onOwn: number;
  withBooster: number;
  withAd: number;
  withBoth: number;
  avgFails: number;
}

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);

async function rows(fn: string, args: Record<string, unknown>): Promise<Row[]> {
  if (!supabase) throw new Error('The database is not connected yet.');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

export async function getPlayerLevels(gameId: string, search: string): Promise<PlayerLevels[]> {
  return (await rows('admin_player_levels', { p_game: gameId, p_search: search.trim() || null })).map((r) => ({
    userId: String(r.user_id),
    username: String(r.username),
    topLevel: num(r.top_level),
    passed: num(r.passed),
    onOwn: num(r.on_own),
    withBooster: num(r.with_booster),
    withAd: num(r.with_ad),
    withBoth: num(r.with_both),
    lastAt: String(r.last_at ?? ''),
  }));
}

export async function getPlayerLevelDetail(userId: string, gameId: string): Promise<PlayerLevel[]> {
  return (await rows('admin_player_level_detail', { p_user: userId, p_game: gameId })).map((r) => ({
    level: num(r.level),
    help: String(r.help) as LevelHelp,
    fails: num(r.fails),
    passedAt: String(r.passed_at ?? ''),
  }));
}

export async function getLevelDifficulty(gameId: string): Promise<LevelDifficulty[]> {
  return (await rows('admin_level_difficulty', { p_game: gameId })).map((r) => ({
    level: num(r.level),
    players: num(r.players),
    onOwn: num(r.on_own),
    withBooster: num(r.with_booster),
    withAd: num(r.with_ad),
    withBoth: num(r.with_both),
    avgFails: num(r.avg_fails),
  }));
}
