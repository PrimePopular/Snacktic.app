import { useCallback, useEffect, useState } from 'react';
import { Loading } from '../../shared/components';
import { PostCard } from './PostCard';
import type { PostActions } from './PostCard';
import { getThread } from './spreadService';
import type { SpreadPost } from './spreadService';

/** One post in the middle, the posts it answers above it (oldest first), the responses under it. */
export function ThreadView({ postId, actions, refreshKey, onRespond }: { postId: string; actions: PostActions; refreshKey: number; onRespond: (p: SpreadPost) => void }) {
  const [rows, setRows] = useState<SpreadPost[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setRows(await getThread(postId)); setError(''); } catch (e) { setRows([]); setError(e instanceof Error ? e.message : 'Could not open this post.'); }
  }, [postId]);
  useEffect(() => { void load(); }, [load, refreshKey]);

  if (!rows) return <Loading label="Opening post" />;
  const at = rows.findIndex((r) => r.id === postId);
  if (at < 0) return <p className="form-error" role="alert">{error || 'This post is no longer available.'}</p>;
  const above = rows.slice(0, at);
  const focal = rows[at];
  const below = rows.slice(at + 1);
  const here: PostActions = { ...actions, onOpen: (p) => { if (p.id !== postId) actions.onOpen?.(p); } };
  return (
    <div className="sp sp-thread">
      <div className="sp-list">
        {above.map((p) => <div key={p.id} className="sp-thread__up"><PostCard post={{ ...p, orig: null }} onChanged={() => void load()} {...here} /></div>)}
        <PostCard post={{ ...focal, orig: null }} onChanged={() => void load()} big {...here} />
        <button type="button" className="sp-replybar" onClick={() => onRespond(focal)}>Post your response</button>
        {below.length === 0 && <p className="sp-thread__none text-secondary">No responses yet. Be the first.</p>}
        {below.length > 0 && <div className="sp-thread__replies">{below.map((p) => <PostCard key={p.id} post={{ ...p, orig: null }} onChanged={() => void load()} {...here} />)}</div>}
      </div>
    </div>
  );
}
