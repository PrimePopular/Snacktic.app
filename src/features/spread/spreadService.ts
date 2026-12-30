/** The feed ("Spread"). Part 1: posts with pictures and real views. See supabase/077_feed.sql. */
import { pictureUrl } from '../../services/pictures';
import { supabase } from '../../services/database';

export interface SpreadPost {
  id: string; authorId: string; username: string; avatarUrl: string | null; body: string; images: string[]; createdAt: string;
  edited: boolean; mine: boolean; showViews: boolean;
  /** null when the number is hidden from this reader. */
  views: number | null;
  /** Everyone sees this total. Nobody sees who gave. */
  generated: number;
  myGiven: number;
  canUndo: boolean;
  claimAmount: number;
  claimed: boolean;
  claimOpen: boolean;
  /** A post from the Snacktic account. It has no author. */
  official: boolean;
  repostCount: number;
  replyCount: number;
  myReposted: boolean;
  mySaved: boolean;
  /** The post this one answers, if it is a response. */
  orig: SpreadOriginal | null;
  /** True when that post is itself an answer to another post. */
  origParent: boolean;
}
export interface SpreadOriginal { id: string; username: string; avatarUrl: string | null; body: string; images: string[]; official: boolean; gone: boolean }
export interface OwnerSpreadPost {
  id: string; username: string; body: string; createdAt: string; realViews: number; shownViews: number; boostTotal: number; boostDays: number;
  showViews: boolean; deleted: boolean; viewsFrom: number;
}
export const SPREAD_PAGE = 10;

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}
async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(fn, args);
  if (error && /permission denied|jwt|sign in first/i.test(error.message)) throw new Error('Sign in to use the feed.');
  if (error) throw new Error(error.message.includes('function') ? 'The feed is not set up yet (supabase/077 has not been run).' : error.message);
  return data as T;
}
/** Pictures made by students live in the feed bucket. Old Billboard pictures keep their own place and start with "pic:". */
export const imageUrl = (path: string) => (path.startsWith('pic:') ? pictureUrl(path.slice(4)) : client().storage.from('feed').getPublicUrl(path).data.publicUrl);

interface Row {
  id: string; author_id: string; username: string; avatar_url: string | null; body: string; images: string[]; created_at: string;
  edited: boolean; mine: boolean; show_views: boolean; shown_views: number | null;
  generated: number; my_given: number; can_undo: boolean; claim_amount: number; claimed: boolean; claim_open: boolean; official?: boolean;
  repost_count?: number; reply_count?: number; my_reposted?: boolean; my_saved?: boolean; orig_id?: string | null; orig_username?: string | null; orig_avatar?: string | null; orig_body?: string | null; orig_images?: string[] | null; orig_official?: boolean; orig_gone?: boolean; orig_parent?: boolean;
}
function mapRows(rows: Row[] | null): SpreadPost[] {
  return (rows ?? []).map((r) => ({
    id: r.id, authorId: r.author_id ?? '', username: r.username, avatarUrl: r.avatar_url, body: r.body, images: r.images ?? [], createdAt: r.created_at,
    edited: r.edited, mine: r.mine, showViews: r.show_views, views: r.shown_views,
    generated: r.generated ?? 0, myGiven: r.my_given ?? 0, canUndo: !!r.can_undo, claimAmount: r.claim_amount ?? 0, claimed: !!r.claimed, claimOpen: !!r.claim_open, official: !!r.official,
    repostCount: r.repost_count ?? 0, replyCount: r.reply_count ?? 0, myReposted: !!r.my_reposted, mySaved: !!r.my_saved,
    origParent: !!r.orig_parent,
    orig: r.orig_id ? { id: r.orig_id, username: r.orig_username ?? 'Student', avatarUrl: r.orig_avatar ?? null, body: r.orig_body ?? '', images: r.orig_images ?? [], official: !!r.orig_official, gone: !!r.orig_gone } : null,
  }));
}
export async function listSpread(before?: string, official = false): Promise<SpreadPost[]> {
  let rows: Row[] | null;
  try {
    rows = await call<Row[] | null>('feed_list', { p_limit: SPREAD_PAGE, p_before: before ?? null, p_official: official });
  } catch (e) {
    // an older database (before supabase/080) still has the two-argument list: use it so the feed opens.
    if (official || !(e instanceof Error) || !/feed_list|schema cache|not set up/i.test(e.message)) throw e;
    rows = await call<Row[] | null>('feed_list', { p_limit: SPREAD_PAGE, p_before: before ?? null });
  }
  return mapRows(rows);
}
/** A few older posts picked for this person (trending, people they know, what similar students liked, one new topic), mixed into the Feed. */
export async function listResurface(): Promise<SpreadPost[]> {
  try { return mapRows(await call<Row[] | null>('feed_resurface', { p_limit: 6 })); } catch { return []; }
}
/** A post with the posts above it and the responses under it, in reading order. */
export async function getThread(id: string): Promise<SpreadPost[]> { return mapRows(await call<Row[] | null>('feed_thread', { p_post: id })); }
export type UserKind = 'posts' | 'reposts' | 'saved';
export async function listUserPosts(userId: string, kind: UserKind, before?: string): Promise<SpreadPost[]> {
  return mapRows(await call<Row[] | null>('feed_user_posts', { p_user: userId, p_kind: kind, p_before: before ?? null, p_limit: SPREAD_PAGE }));
}
export interface PublicProfile { userId: string; username: string; bio: string; banner: string | null; avatarUrl: string | null; posts: number; reposts: number; style: unknown }
export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  const rows = await call<{ user_id: string; username: string; bio: string; banner: string | null; avatar_url: string | null; posts: number; reposts: number; style?: unknown }[] | null>('feed_profile', { p_user: userId });
  const r = rows?.[0];
  return r ? { userId: r.user_id, username: r.username, bio: r.bio, banner: r.banner, avatarUrl: r.avatar_url, posts: r.posts, reposts: r.reposts, style: r.style ?? {} } : null;
}
export const toggleRepost = (id: string) => call<boolean>('feed_toggle_repost', { p_post: id });
export const toggleSave = (id: string) => call<boolean>('feed_toggle_save', { p_post: id });

/** Shrinks a picture to at most 1080px wide and about 100 to 250 KB before it leaves the phone. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1080 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot resize pictures.');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.78, 0.66, 0.55, 0.45]) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q));
    if (blob && blob.size <= 250_000) return blob;
  }
  throw new Error('That picture is too big. Try a smaller one.');
}

async function uploadPics(userId: string, files: File[], max: number): Promise<string[]> {
  const paths: string[] = [];
  for (const f of files.slice(0, max)) {
    if (!f.type.startsWith('image/')) throw new Error('Only pictures for now.');
    const blob = await shrink(f);
    const path = `${userId}/${Date.now()}-${paths.length}.jpg`;
    const up = await client().storage.from('feed').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (up.error) throw new Error(up.error.message.toLowerCase().includes('bucket') ? 'Pictures are not set up yet (run supabase/077).' : up.error.message);
    paths.push(path);
  }
  return paths;
}

export async function createSpreadPost(userId: string, body: string, files: File[], asSnacktic = false, replyTo: string | null = null): Promise<void> {
  const paths = await uploadPics(userId, files, asSnacktic ? 10 : 4);
  const args: Record<string, unknown> = { p_body: body, p_images: paths };
  if (asSnacktic) args.p_as_snacktic = true;
  if (replyTo) args.p_reply_to = replyTo;
  await call('feed_create_post', args);
}

// ── Scheduled posts (only for accounts the owner has allowed) ──
export interface ScheduledPost { id: string; body: string; images: string[]; at: string; asSnacktic: boolean; by: string; mine: boolean }
export const canSchedule = async (): Promise<boolean> => !!(await call<boolean | null>('can_schedule'));
export async function schedulePost(userId: string, body: string, files: File[], asSnacktic: boolean, at: Date): Promise<void> {
  const paths = await uploadPics(userId, files, asSnacktic ? 10 : 4);
  await call('schedule_post', { p_body: body, p_images: paths, p_as_snacktic: asSnacktic, p_at: at.toISOString() });
}
export async function myScheduled(): Promise<ScheduledPost[]> { return (await call<ScheduledPost[] | null>('my_scheduled')) ?? []; }
export const cancelScheduled = (id: string) => call<void>('cancel_scheduled', { p_id: id });
export const ownerSetScheduler = (username: string, on: boolean) => call<string>('owner_set_scheduler', { p_username: username, p_on: on });
export async function ownerSchedulers(): Promise<{ username: string }[]> { return (await call<{ username: string }[] | null>('owner_schedulers')) ?? []; }

export const editSpreadPost = (id: string, body: string) => call<void>('feed_edit_post', { p_id: id, p_body: body });
export const deleteSpreadPost = (id: string) => call<void>('feed_delete_post', { p_id: id });
export const setSpreadShowViews = (id: string, show: boolean) => call<void>('feed_set_show_views', { p_id: id, p_show: show });
export async function recordSpreadViews(ids: string[]): Promise<void> {
  if (!supabase || ids.length === 0) return;
  try { await call('feed_record_views', { p_ids: ids }); } catch { /* views are best effort */ }
}

interface OwnerRow {
  id: string; username: string; body: string; created_at: string; real_views: number; shown_views: number; boost_total: number; boost_days: number;
  show_views: boolean; deleted: boolean; views_from: number;
}
export async function ownerSpreadOverview(): Promise<OwnerSpreadPost[]> {
  const rows = await call<OwnerRow[] | null>('owner_feed_overview');
  return (rows ?? []).map((r) => ({ id: r.id, username: r.username, body: r.body, createdAt: r.created_at, realViews: r.real_views, shownViews: r.shown_views, boostTotal: r.boost_total, boostDays: Number(r.boost_days), showViews: r.show_views, deleted: r.deleted, viewsFrom: r.views_from }));
}
export const ownerDeleteBillboardPosts = () => call<number>('owner_delete_billboard_posts');
export const ownerSpreadBoost = (id: string, total: number, days: number) => call<void>('owner_feed_boost', { p_id: id, p_total: total, p_days: days });
export const teamDeletePost = (id: string) => call<number>('team_delete_post', { p_id: id });
export interface BoostingRow { postId: string; by: string; body: string; arrived: number; remaining: number; goal: number; lastAt: string }
export async function ownerBoosting(): Promise<BoostingRow[]> { return (await call<BoostingRow[] | null>('owner_boosting')) ?? []; }
export async function ownerBadgeRules(): Promise<Record<string, number>> { return (await call<Record<string, number> | null>('owner_badge_rules')) ?? {}; }
export const ownerSetBadgeRule = (slug: string, threshold: number) => call<void>('owner_set_badge_rule', { p_slug: slug, p_threshold: threshold });
export const ownerSpreadViewsFrom = (n: number) => call<void>('owner_set_feed_views_from', { p_n: n });

/** Points: a contribution is a transfer from you to the post. */
export const contributeToPost = (id: string, amount?: number) => call<number>('feed_contribute', { p_post: id, p_amount: amount ?? null });
export const takeBackContribution = (id: string) => call<number>('feed_uncontribute', { p_post: id });
export const claimPost = (id: string) => call<number>('feed_claim', { p_post: id });
/** Settling old posts is housekeeping: once every ten minutes per phone is plenty. */
export const settleSpread = async () => {
  try {
    const last = Number(localStorage.getItem('snacktic.spread.settledAt') || 0);
    if (Date.now() - last < 10 * 60 * 1000) return;
    localStorage.setItem('snacktic.spread.settledAt', String(Date.now()));
  } catch { /* private mode: just run it */ }
  try { await call<number>('feed_settle'); } catch { /* best effort */ }
};
export async function getMyTap(): Promise<number> {
  try { return await call<number>('feed_my_tap'); } catch { return 2; }
}
export const setMyTap = (n: number) => call<number>('feed_set_tap', { p_amount: n });
export const ownerSpreadRules = (maxTap: number, claimAfter: number, windowDays: number) => call<void>('owner_set_feed_rules', { p_max_tap: maxTap, p_claim_after: claimAfter, p_window: windowDays });

/** The Snacktic account: a pretend profile that admins post as. */
export interface SnackticProfile { bio: string; banner: string; canPost: boolean }
export async function getSnackticProfile(): Promise<SnackticProfile> {
  try {
    const rows = await call<{ bio: string; banner: string; can_post: boolean }[] | null>('feed_snacktic_profile');
    const r = rows?.[0];
    return { bio: r?.bio ?? 'The official account of Snacktic.', banner: r?.banner ?? 'sunrise', canPost: !!r?.can_post };
  } catch { return { bio: 'The official account of Snacktic.', banner: 'sunrise', canPost: false }; }
}
export interface PosterRow { userId: string; username: string; allowed: boolean }
export async function ownerSnackticPosters(): Promise<PosterRow[]> {
  const rows = await call<{ user_id: string; username: string; allowed: boolean }[] | null>('owner_snacktic_posters');
  return (rows ?? []).map((r) => ({ userId: r.user_id, username: r.username, allowed: r.allowed }));
}
export const ownerSetSnackticPoster = (id: string, on: boolean) => call<void>('owner_set_snacktic_poster', { p_user: id, p_on: on });
export const ownerSetSnackticProfile = (bio: string, banner: string) => call<void>('owner_set_snacktic_profile', { p_bio: bio, p_banner: banner });
export const ownerSnackticPool = () => call<number>('owner_snacktic_pool');

/** What the person does with posts. The Feed learns from it. See supabase/105_feed_brain.sql. */
export type FeedSignalKind = 'read' | 'open' | 'skip' | 'hide';
export interface FeedSignal { post: string; kind: FeedSignalKind }
export async function sendFeedSignals(events: FeedSignal[]): Promise<void> {
  if (!supabase || events.length === 0) return;
  try { await call('feed_signal', { p_events: events.slice(0, 40) }); } catch { /* learning is best effort */ }
}
/** "Not interested": this post never comes back and the Feed shows less like it. */
export async function hideFeedPost(id: string): Promise<void> { await call('feed_signal', { p_events: [{ post: id, kind: 'hide' }] }); }

export interface FeedWeight { key: string; value: number; note: string; def: number }
export interface FeedBrainReport {
  signals: Partial<Record<FeedSignalKind, number>>;
  people: { total: number; learning: number; picked: number };
  posts30: number; untagged30: number;
  topics: { topic: string; words: number; posts: number; interest: number }[];
  hidden: { id: string; text: string; hides: number }[];
}
export async function ownerFeedWeights(): Promise<FeedWeight[]> {
  const rows = await call<{ key: string; value: number; note: string; def: number }[] | null>('owner_feed_weights');
  return (rows ?? []).map((r) => ({ key: r.key, value: Number(r.value), note: r.note, def: Number(r.def) }));
}
export const ownerSetFeedWeight = (key: string, value: number) => call<void>('owner_set_feed_weight', { p_key: key, p_value: value });
export const ownerResetFeedWeights = () => call<void>('owner_reset_feed_weights');
export const ownerFeedBrain = () => call<FeedBrainReport>('owner_feed_brain');
export async function ownerTopicWords(): Promise<{ topic: string; words: string[] }[]> { return (await call<{ topic: string; words: string[] }[] | null>('owner_topic_words')) ?? []; }
export const ownerAddTopicWords = (topic: string, words: string) => call<number>('owner_add_topic_words', { p_topic: topic, p_words: words });
export const ownerRemoveTopicWord = (word: string) => call<void>('owner_remove_topic_word', { p_word: word });
export const ownerRetagPosts = () => call<number>('owner_retag_posts');

/** Poll counts, one number per option. Empty until you have voted (or if you wrote the post). */
export interface PollResult { counts: number[]; mine: number | null }
export async function pollResults(postId: string, options: number): Promise<PollResult | null> {
  const rows = await call<{ choice: number; votes: number; mine: boolean }[] | null>('poll_results', { p_post: postId });
  if (!rows || rows.length === 0) return null;
  const counts = Array.from({ length: options }, (_, i) => Number(rows.find((r) => r.choice === i)?.votes ?? 0));
  const mine = rows.find((r) => r.mine);
  return { counts, mine: mine ? mine.choice : null };
}
export const pollVote = (postId: string, choice: number) => call<void>('poll_vote', { p_post: postId, p_choice: choice });
