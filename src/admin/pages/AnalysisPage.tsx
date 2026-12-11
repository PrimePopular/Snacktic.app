import { useEffect, useState } from 'react';
import { listAllAds } from '../../features/ads';
import type { Ad } from '../../features/ads';
import { areaLabels, getFriendScans, getFriendStats, scanOutcomeLabels, getGameStats, getOverview, getRewardStats, getRewardViewStats, getStaffActions, getStaffSummary, getTopPlayers } from '../../features/points';
import type { FriendScan, FriendStat, GameStat, Overview, RewardStat, RewardViewStat, StaffAction, StaffSummary, TopPlayer } from '../../features/points';
import { Button, Card, EmptyState, Loading, SelectField } from '../../shared/components';
import { AdAnalyticsPanel } from './AdAnalyticsPanel';
import { PlayerAnalysis } from './PlayerAnalysis';
import { PointsAnalysisPage } from './PointsAnalysisPage';

type Tab = 'overview' | 'games' | 'ads' | 'points' | 'rewards' | 'friends' | 'staff';
const tabs: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'games', label: 'Games' },
  { id: 'ads', label: 'Ads' },
  { id: 'points', label: 'Points' },
  { id: 'rewards', label: 'Rewards' },
  { id: 'friends', label: 'Find a Friend' },
  { id: 'staff', label: 'Who posted' },
];
const n = (v: number) => v.toLocaleString();

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card as="div">
      <p className="text-xs text-secondary">{label}</p>
      <p style={{ fontFamily: 'var(--font-heading)', fontSize: '1.6rem', margin: 0 }}>{value}</p>
      {note && <p className="text-xs text-secondary">{note}</p>}
    </Card>
  );
}

/** Wraps a block that loads once, with a friendly message if the database update has not been run yet. */
function useLoad<T>(load: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    load()
      .then((d) => active && setData(d))
      .catch((e: unknown) => active && setError(e instanceof Error ? `${e.message}. Has supabase/028 been run?` : 'Something went wrong.'));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error };
}

const Problem = ({ text }: { text: string }) => (
  <p className="form-error" role="alert">
    {text}
  </p>
);

function OverviewTab() {
  const { data, error } = useLoad<Overview>(getOverview, []);
  if (error) return <Problem text={error} />;
  if (!data) return <Loading label="Loading" />;
  return (
    <div className="analysis-grid">
      <Stat label="Students" value={n(data.students)} note={`${n(data.new7d)} joined in the last 7 days`} />
      <Stat label="Active right now" value={n(data.active15m)} note="Played or earned in the last 15 minutes" />
      <Stat label="Active in the last 24 hours" value={n(data.active24h)} />
      <Stat label="Game plays, last 24 hours" value={n(data.plays24h)} />
      <Stat label="Points earned, last 24 hours" value={n(data.pointsEarned24h)} />
      <Stat label="Points spent, last 24 hours" value={n(data.pointsSpent24h)} />
      <Stat label="Reward orders, last 7 days" value={n(data.orders7d)} />
      <Stat label="Friends invited, last 7 days" value={n(data.friends7d)} />
    </div>
  );
}

function GamesTab() {
  const [part, setPart] = useState<'plays' | 'players'>('plays');
  return (
    <>
      <div className="market-tabs" role="tablist" aria-label="Game analysis sections">
        <button type="button" role="tab" aria-selected={part === 'plays'} className={`market-tab ${part === 'plays' ? 'market-tab--on' : ''}`} onClick={() => setPart('plays')}>
          Plays
        </button>
        <button type="button" role="tab" aria-selected={part === 'players'} className={`market-tab ${part === 'players' ? 'market-tab--on' : ''}`} onClick={() => setPart('players')}>
          Player analysis
        </button>
      </div>
      {part === 'plays' ? <GamePlays /> : <PlayerAnalysis />}
    </>
  );
}

function GamePlays() {
  const [days, setDays] = useState('30');
  const stats = useLoad<GameStat[]>(() => getGameStats(Number(days)), [days]);
  const top = useLoad<TopPlayer[]>(() => getTopPlayers(Number(days)), [days]);
  return (
    <>
      <SelectField label="Period" value={days} onChange={(e) => setDays(e.target.value)}>
        <option value="1">Last 24 hours</option>
        <option value="7">Last 7 days</option>
        <option value="30">Last 30 days</option>
        <option value="90">Last 90 days</option>
      </SelectField>
      {stats.error && <Problem text={stats.error} />}
      {!stats.data && !stats.error && <Loading label="Loading games" />}
      {stats.data && stats.data.length === 0 && <EmptyState title="No games played in this period">Plays show up here once students finish a game while signed in.</EmptyState>}
      {stats.data && stats.data.length > 0 && (
        <ul className="activity-list">
          {stats.data.map((g) => (
            <li key={`${g.gameId}-${g.mode}`} className="activity-row">
              <strong>
                {g.gameId}
                {g.mode !== 'default' ? ` · ${g.mode}` : ''}
              </strong>
              <span className="text-xs text-secondary">
                {n(g.plays)} plays · {n(g.players)} players · {n(g.playsToday)} today · {n(g.playersNow)} playing in the last 15 min · average score {g.avgScore} · best {n(g.bestScore)} · {n(g.pointsPaid)} points paid
              </span>
            </li>
          ))}
        </ul>
      )}
      {top.data && top.data.length > 0 && (
        <>
          <h3>Most active players in each game</h3>
          <ul className="activity-list">
            {top.data.map((p, i) => (
              <li key={`${p.gameId}-${p.username}-${i}`} className="activity-row">
                <span>
                  <strong>{p.gameId}</strong> · {p.username}
                </span>
                <span className="text-xs text-secondary">
                  {n(p.plays)} plays · {n(p.points)} points
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function AdsTab() {
  const { data, error } = useLoad<Ad[]>(listAllAds, []);
  if (error) return <Problem text={error} />;
  if (!data) return <Loading label="Loading ads" />;
  if (data.length === 0) return <EmptyState title="No ads yet">Create an ad under Ads and its results show up here.</EmptyState>;
  return <AdAnalyticsPanel ads={data} />;
}

function RewardsTab() {
  const [days, setDays] = useState('30');
  const { data, error } = useLoad<RewardStat[]>(() => getRewardStats(Number(days)), [days]);
  const views = useLoad<RewardViewStat[]>(() => getRewardViewStats(Number(days)), [days]);
  return (
    <>
      <SelectField label="Period" value={days} onChange={(e) => setDays(e.target.value)}>
        <option value="7">Last 7 days</option>
        <option value="30">Last 30 days</option>
        <option value="90">Last 90 days</option>
        <option value="365">Last year</option>
      </SelectField>
      {error && <Problem text={error} />}
      {!data && !error && <Loading label="Loading" />}
      {data && data.length === 0 && <EmptyState title="Nothing redeemed in this period">Orders and digital purchases show up here.</EmptyState>}
      {data && data.length > 0 && (
        <ul className="activity-list">
          {data.map((r) => (
            <li key={`${r.name}-${r.kind}`} className="activity-row">
              <strong>{r.name}</strong>
              <span className="text-xs text-secondary">
                {r.kind === 'digital' ? 'Digital' : 'Physical'} · {n(r.redemptions)} redeemed · {n(r.students)} students · {n(r.pointsSpent)} points spent
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3>What students open and how long they look</h3>
      {views.error && <Problem text={views.error} />}
      {!views.data && !views.error && <Loading label="Loading" />}
      {views.data && views.data.length === 0 && <EmptyState title="No reward has been opened yet">When a signed-in student taps a reward to see its details, it shows up here.</EmptyState>}
      {views.data && views.data.length > 0 && (
        <ul className="activity-list">
          {views.data.map((v) => (
            <li key={`${v.name}-${v.kind}`} className="activity-row">
              <strong>{v.name}</strong>
              <span className="text-xs text-secondary">
                {n(v.opens)} opens · {n(v.viewers)} students · about {v.avgSeconds.toLocaleString(undefined, { maximumFractionDigits: 1 })} seconds each
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function FriendsTab() {
  const { data, error } = useLoad<FriendStat[]>(getFriendStats, []);
  const [offset, setOffset] = useState(0);
  const scans = useLoad<FriendScan[]>(() => getFriendScans(offset), [offset]);
  const fmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <>
      {error && <Problem text={error} />}
      {!data && !error && <Loading label="Loading" />}
      {data && data.length === 0 && <EmptyState title="No Find a Friend challenges yet">Start one under Find a Friend.</EmptyState>}
      {data && data.length > 0 && (
        <ul className="activity-list">
          {data.map((f, i) => (
            <li key={`${f.campaign}-${i}`} className="activity-row">
              <strong>{f.campaign}</strong>
              <span className="text-xs text-secondary">
                {n(f.invites)} friends invited · {n(f.inviters)} inviters · {n(f.pointsPaid)} points paid
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3>Every scan, including ones that earned nothing</h3>
      <p className="text-secondary text-small">Recording starts when supabase/035 is run.</p>
      {scans.error && <Problem text={scans.error.replace('028', '035')} />}
      {scans.data && scans.data.length === 0 && <p className="text-secondary text-small">No scans recorded yet.</p>}
      {scans.data && scans.data.length > 0 && (
        <ul className="activity-list">
          {scans.data.map((s, i) => (
            <li key={`${s.at}-${i}`} className="activity-row">
              <span>
                <strong>{s.scanner || 'Someone'}</strong> used {s.referrer ? `${s.referrer}'s` : 'a'} code: {scanOutcomeLabels[s.outcome] ?? s.outcome}
              </span>
              <span className="text-xs text-secondary">{fmt.format(new Date(s.at))}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="game-result__actions">
        <Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 40))}>
          Newer
        </Button>
        <Button variant="secondary" disabled={!scans.data || scans.data.length < 40} onClick={() => setOffset(offset + 40)}>
          Older
        </Button>
      </div>
    </>
  );
}

const whenFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Who posted or changed what. Every create, edit and delete by an admin, helper or editor is recorded and cannot be removed. */
function StaffTab() {
  const [days, setDays] = useState('30');
  const [actor, setActor] = useState<StaffSummary | null>(null);
  const [offset, setOffset] = useState(0);
  const summary = useLoad<StaffSummary[]>(() => getStaffSummary(Number(days)), [days]);
  const actions = useLoad<StaffAction[]>(() => getStaffActions(actor?.actorId ?? null, offset), [actor, offset]);
  return (
    <>
      <p className="text-secondary text-small">Recording starts when supabase/030 is run. Tap a name to see only their actions.</p>
      <SelectField label="Summary period" value={days} onChange={(e) => setDays(e.target.value)}>
        <option value="7">Last 7 days</option>
        <option value="30">Last 30 days</option>
        <option value="90">Last 90 days</option>
        <option value="365">Last year</option>
      </SelectField>
      {summary.error && <Problem text={summary.error.replace('028', '030')} />}
      {!summary.data && !summary.error && <Loading label="Loading" />}
      {summary.data && summary.data.length === 0 && <EmptyState title="Nothing recorded yet">Posts and changes by your team show up here from now on.</EmptyState>}
      {summary.data && summary.data.length > 0 && (
        <ul className="activity-list">
          {summary.data.map((s) => (
            <li key={s.actorId ?? s.name} className="activity-row">
              <button type="button" className="link-button" onClick={() => { setOffset(0); setActor(actor?.actorId === s.actorId ? null : s); }}>
                {s.name || 'Unknown'} {s.role && <small>({s.role})</small>}
              </button>
              <span className="text-xs text-secondary">
                {n(s.created)} posted · {n(s.edited)} edited · {n(s.deleted)} deleted{s.lastAt ? ` · last ${whenFmt.format(new Date(s.lastAt))}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3>{actor ? `Actions by ${actor.name}` : 'Latest actions by everyone'}</h3>
      {actions.data && actions.data.length === 0 && <p className="text-secondary text-small">No actions.</p>}
      {actions.data && actions.data.length > 0 && (
        <ul className="activity-list">
          {actions.data.map((a, i) => (
            <li key={`${a.at}-${i}`} className="activity-row">
              <span>
                <strong>{a.name}</strong> {a.action} {areaLabels[a.area] ?? a.area}
                {a.title ? `: ${a.title}` : ''}
              </span>
              <span className="text-xs text-secondary">{whenFmt.format(new Date(a.at))}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="game-result__actions">
        <Button variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 40))}>
          Newer
        </Button>
        <Button variant="secondary" disabled={!actions.data || actions.data.length < 40} onClick={() => setOffset(offset + 40)}>
          Older
        </Button>
      </div>
    </>
  );
}

/**
 * One place for everything: the numbers right now, games (who plays what), ads, points (with the flag rule for cheating),
 * rewards and Find a Friend. Owner only. Only nicknames are shown.
 */
export function AnalysisPage() {
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <section aria-labelledby="an-heading">
      <h1 id="an-heading">Analysis</h1>
      <div className="market-tabs" role="tablist" aria-label="Analysis sections">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`market-tab ${tab === t.id ? 'market-tab--on' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <OverviewTab />}
      {tab === 'games' && <GamesTab />}
      {tab === 'ads' && <AdsTab />}
      {tab === 'points' && <PointsAnalysisPage embedded />}
      {tab === 'rewards' && <RewardsTab />}
      {tab === 'friends' && <FriendsTab />}
      {tab === 'staff' && <StaffTab />}
    </section>
  );
}
