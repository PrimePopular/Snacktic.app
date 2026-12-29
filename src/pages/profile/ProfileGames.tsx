import { useEffect, useState } from 'react';
import { Link } from '../../core/router';
import { shareCard } from '../../features/share/shareCard';
import { findGame } from '../../games/registry';
import { supabase } from '../../services/database';
import { EmptyState, Loading } from '../../shared/components';

interface Play { game_id: string; score: number; played_at: string }
interface Summary { id: string; title: string; best: number; plays: number; last: string }

const ago = (iso: string) => {
  const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

/** Recently played games, the best score in each, and a button to challenge friends with it. All from the person's own plays. */
export function ProfileGames({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Summary[] | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    let on = true;
    void (async () => {
      if (!supabase) { setRows([]); return; }
      const { data, error } = await supabase.from('game_plays').select('game_id, score, played_at').eq('user_id', userId).order('played_at', { ascending: false }).limit(400);
      if (!on) return;
      if (error || !data) { setRows([]); return; }
      const by = new Map<string, Summary>();
      for (const p of data as Play[]) {
        const g = findGame(p.game_id);
        const cur = by.get(p.game_id);
        if (!cur) by.set(p.game_id, { id: p.game_id, title: g?.title ?? p.game_id, best: p.score, plays: 1, last: p.played_at });
        else { cur.best = Math.max(cur.best, p.score); cur.plays += 1; }
      }
      setRows([...by.values()]);
    })();
    return () => { on = false; };
  }, [userId]);

  async function share(r: Summary) {
    const res = await shareCard({ kind: 'Game', title: r.title, lines: [`My best: ${r.best}`, 'Can you beat me?'] }, `I scored ${r.best} in ${r.title} on Snacktic. Can you beat me?`);
    setNote(res === 'copied' ? 'Copied. Paste it to a friend.' : res === 'failed' ? "Couldn't share" : 'Shared');
    window.setTimeout(() => setNote(''), 2500);
  }

  if (!rows) return <Loading label="Loading your games" />;
  if (rows.length === 0) return <EmptyState title="No games played yet">Play a game and your best scores show here.</EmptyState>;
  return (
    <>
      <h3 className="pf-sub">Recently played</h3>
      <ul className="pf-chips">
        {rows.slice(0, 5).map((r) => <li key={r.id}><Link to={`/games/${r.id}`} className="pf-chip"><strong>{r.title}</strong><small>{ago(r.last)}</small></Link></li>)}
      </ul>
      <h3 className="pf-sub">Personal bests</h3>
      <ul className="pf-bests">
        {[...rows].sort((a, b) => b.plays - a.plays).map((r) => (
          <li key={r.id}>
            <span><strong>{r.title}</strong><small>{r.plays} {r.plays === 1 ? 'play' : 'plays'} so far</small></span>
            <b>{r.best}</b>
            <button type="button" className="pf-share" aria-label={`Share your best in ${r.title}`} onClick={() => void share(r)}>Share</button>
          </li>
        ))}
      </ul>
      {note && <p role="status" className="text-secondary">{note}</p>}
    </>
  );
}
