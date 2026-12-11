import { useEffect, useState } from 'react';
import { getLevelDifficulty, getPlayerLevelDetail, getPlayerLevels } from '../../features/points';
import type { LevelDifficulty, LevelHelp, PlayerLevel, PlayerLevels } from '../../features/points';
import { Button, EmptyState, Loading, SelectField, TextField } from '../../shared/components';
import { classicGames } from '../../games/registry';

type View = 'players' | 'levels';
const n = (v: number) => v.toLocaleString();
const helpLabel: Record<LevelHelp, string> = { none: 'On their own', booster: 'Booster', ad: 'Watched an ad', both: 'Ad and booster' };

/** Small loader with a friendly message when the database update has not been run yet. */
function useRows<T>(load: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    load()
      .then((d) => active && setData(d))
      .catch((e: unknown) => active && setError(e instanceof Error ? `${e.message}. Has supabase/050 been run?` : 'Something went wrong.'));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error };
}

function PlayerDetail({ player, gameId }: { player: PlayerLevels; gameId: string }) {
  const { data, error } = useRows<PlayerLevel[]>(() => getPlayerLevelDetail(player.userId, gameId), [player.userId, gameId]);
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!data) return <Loading label="Loading levels" />;
  const helped = data.filter((l) => l.help !== 'none');
  return (
    <div className="player-detail">
      <p className="text-xs text-secondary">
        {n(player.passed)} levels cleared: {n(player.onOwn)} on their own, {n(player.withBooster)} with a booster, {n(player.withAd)} with an ad
        {player.withBoth > 0 ? `, ${n(player.withBoth)} with both` : ''}.
      </p>
      {helped.length > 0 && (
        <>
          <h4>Levels that needed help</h4>
          <ul className="activity-list">
            {helped.map((l) => (
              <li key={l.level} className="activity-row">
                <strong>Level {l.level}</strong>
                <span className="text-xs text-secondary">
                  {helpLabel[l.help]}
                  {l.fails > 0 ? ` · failed ${l.fails} time${l.fails === 1 ? '' : 's'} first` : ''}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <details>
        <summary>All {n(data.length)} cleared levels</summary>
        <ul className="activity-list">
          {data.map((l) => (
            <li key={l.level} className="activity-row">
              <strong>Level {l.level}</strong>
              <span className="text-xs text-secondary">
                {helpLabel[l.help]}
                {l.fails > 0 ? ` · failed ${l.fails} first` : ''}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function PlayersView({ gameId }: { gameId: string }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const { data, error } = useRows<PlayerLevels[]>(() => getPlayerLevels(gameId, query), [gameId, query]);
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(search);
          setOpen(null);
        }}
      >
        <TextField label="Find a player" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Username" />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <Loading label="Loading players" />}
      {data && data.length === 0 && <EmptyState title="No levels recorded yet">A level shows up here once a signed-in student clears it. Levels cleared before this update are not in the log.</EmptyState>}
      {data && data.length > 0 && (
        <ul className="activity-list">
          {data.map((p) => (
            <li key={p.userId} className="activity-row activity-row--stack">
              <div className="activity-row">
                <span>
                  <strong>{p.username}</strong> · now on level {p.topLevel + 1}
                </span>
                <span className="text-xs text-secondary">
                  {n(p.passed)} cleared · {n(p.withBooster + p.withAd + p.withBoth)} with help
                </span>
              </div>
              <Button variant="ghost" onClick={() => setOpen(open === p.userId ? null : p.userId)}>
                {open === p.userId ? 'Hide details' : 'Details'}
              </Button>
              {open === p.userId && <PlayerDetail player={p} gameId={gameId} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function LevelsView({ gameId }: { gameId: string }) {
  const { data, error } = useRows<LevelDifficulty[]>(() => getLevelDifficulty(gameId), [gameId]);
  const [hardFirst, setHardFirst] = useState(true);
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!data) return <Loading label="Loading levels" />;
  if (data.length === 0) return <EmptyState title="No levels recorded yet">Difficulty appears once students clear levels.</EmptyState>;
  const helpShare = (l: LevelDifficulty) => (l.players ? (l.withBooster + l.withAd + l.withBoth) / l.players : 0);
  const sorted = [...data].sort((a, b) => (hardFirst ? helpShare(b) - helpShare(a) || b.avgFails - a.avgFails : a.level - b.level));
  const totals = data.reduce((t, l) => ({ ad: t.ad + l.withAd + l.withBoth, booster: t.booster + l.withBooster + l.withBoth, all: t.all + l.players }), { ad: 0, booster: 0, all: 0 });
  return (
    <>
      <p className="text-xs text-secondary">
        Across {n(totals.all)} cleared levels, {n(totals.ad)} were cleared with an ad and {n(totals.booster)} with a booster.
      </p>
      <Button variant="secondary" onClick={() => setHardFirst(!hardFirst)}>
        {hardFirst ? 'Showing hardest first. Show in level order' : 'Showing in level order. Show hardest first'}
      </Button>
      <ul className="activity-list">
        {sorted.slice(0, hardFirst ? 30 : 500).map((l) => (
          <li key={l.level} className="activity-row">
            <strong>Level {l.level}</strong>
            <span className="text-xs text-secondary">
              {n(l.players)} players · {Math.round(helpShare(l) * 100)}% needed help ({n(l.withAd + l.withBoth)} ad, {n(l.withBooster + l.withBoth)} booster) · failed {l.avgFails} times on average first
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Games → Player analysis: who is on which level, and how each level was cleared. */
export function PlayerAnalysis() {
  const [gameId, setGameId] = useState('fuse');
  const [view, setView] = useState<View>('players');
  return (
    <section aria-label="Player analysis">
      <h3>Player analysis</h3>
      <SelectField label="Game" value={gameId} onChange={(e) => setGameId(e.target.value)}>
        {classicGames.map((g) => (
          <option key={g.id} value={g.id}>
            {g.title}
          </option>
        ))}
      </SelectField>
      <div role="tablist" className="market-tabs">
        <button type="button" role="tab" aria-selected={view === 'players'} className={`market-tab ${view === 'players' ? 'market-tab--on' : ''}`} onClick={() => setView('players')}>
          Players
        </button>
        <button type="button" role="tab" aria-selected={view === 'levels'} className={`market-tab ${view === 'levels' ? 'market-tab--on' : ''}`} onClick={() => setView('levels')}>
          Level difficulty
        </button>
      </div>
      {view === 'players' ? <PlayersView gameId={gameId} /> : <LevelsView gameId={gameId} />}
    </section>
  );
}
