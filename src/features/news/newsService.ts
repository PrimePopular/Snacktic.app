import { supabase } from '../../services/database';
import { cached } from '../../services/offlineCache';
import type { NewsItem } from './news.types';

interface Row {
  id: string;
  source: NewsItem['source'];
  source_name: string;
  title: string;
  summary: string;
  image_url: string | null;
  url: string;
  published_at: string;
  like_count?: number;
}

/**
 * The automatic news feed, best stories first. If the news table does not exist yet (supabase/025 not run) or nothing has been
 * fetched, this is an empty list and the News tab stays hidden: students never see a broken or empty panel.
 */
export async function listNews(limit = 30): Promise<NewsItem[]> {
  if (!supabase) return [];
  const db = supabase;
  try {
    const rows = await cached('news-feed', async () => {
      const run = (columns: string) =>
        db.from('news_items').select(columns).eq('hidden', false).order('score', { ascending: false }).order('published_at', { ascending: false }).limit(limit);
      // The like counts arrive with supabase/046. Until it has been run, fall back to the plain list.
      let { data, error } = await run('id, source, source_name, title, summary, image_url, url, published_at, like_count');
      if (error) ({ data, error } = await run('id, source, source_name, title, summary, image_url, url, published_at'));
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as Row[];
    });
    return rows.map((r) => ({ id: r.id, source: r.source, sourceName: r.source_name, title: r.title, summary: r.summary, imageUrl: r.image_url, url: r.url, publishedAt: r.published_at, likeCount: r.like_count ?? 0 }));
  } catch {
    return [];
  }
}

/** Tells the server a signed-in student liked (or un-liked) a story, so popular stories can reach more people. Best effort: never blocks the heart. */
export async function syncNewsLike(newsId: string, userId: string, liked: boolean): Promise<void> {
  if (!supabase) return;
  try {
    if (liked) await supabase.from('news_likes').insert({ news_id: newsId, user_id: userId });
    else await supabase.from('news_likes').delete().eq('news_id', newsId).eq('user_id', userId);
  } catch {
    /* the like still counts on this phone */
  }
}
