import { useRef, useState } from 'react';
import { useAuth } from '../../features/authentication';
import { listLiveAds } from '../../features/ads';
import { listGameItems, logLevelPass, spendGameItem } from '../../features/points';
import type { GameProps } from '../game.types';
import { GameFrame } from '../shared/GameFrame';
import type { GameMessage, SendToGame } from '../shared/GameFrame';
import { ModeChooser } from '../shared/ModeChooser';
import type { ChooserMode } from '../shared/ModeChooser';
import { RewardAdGate } from '../shared/RewardAdGate';
import type { ProgressSpec } from '../shared/gameProgress';

const GAME_ID = 'fuse';

/** Levels, stars, hearts and boosters are kept in the database too. The game's own keys all start with "fuse". */
const PROGRESS: ProgressSpec = { gameId: GAME_ID, prefixes: ['fuse'] };

const MODES: ChooserMode[] = [
  { id: 'classic', label: 'Classic', description: 'Clear levels, earn stars and unlock bonuses.' },
  { id: 'daily', label: 'Daily Challenge', daily: true, description: 'The same boards for everyone. Reach the target score to earn points.' },
];

/** What the game may ask for, and how. Moves and Bombs can be paid for with Crumb Points (the price is in the database); every extra can be had by watching an ad. */
type Extra = 'moves' | 'bombs' | 'heart';
const EXTRAS: Extra[] = ['moves', 'bombs', 'heart'];

interface AdRequest {
  reward: Extra;
  send: SendToGame;
}

/** Fuse (the chain-reaction puzzle). The page lives in public/games/fuse.html. The game never touches Crumb Points: it asks, and the app shows the ad or takes the points. */
export default function Fuse({ start, onFinish, onExit }: GameProps) {
  const { status } = useAuth();
  const signedIn = status === 'signed-in';
  const [session, setSession] = useState<{ mode: string; attemptId?: string } | null>(start ? { mode: start.mode, attemptId: start.attemptId } : null);
  const [ad, setAd] = useState<AdRequest | null>(null);
  const done = useRef(false);
  /** The run's score so far in Classic, sent by the game after each cleared level. Leaving mid-run banks it instead of losing it. */
  const run = useRef<{ score: number; seconds: number } | null>(null);

  if (!session) return <ModeChooser gameId={GAME_ID} modes={MODES} onStart={(mode, attemptId) => setSession({ mode, attemptId })} />;

  /** Tells the game what it may offer. Points are only offered to signed-in students, ads only while there is an ad to show. */
  async function sendHello(send: SendToGame) {
    const [items, ads] = await Promise.all([listGameItems(GAME_ID).catch(() => []), listLiveAds().catch(() => [])]);
    const price = (item: string) => items.find((i) => i.item === item)?.price;
    const rewards: Record<string, string[]> = {};
    const prices: Record<string, number> = {};
    for (const extra of EXTRAS) {
      const via: string[] = [];
      if (ads.length > 0) via.push('ad');
      const cost = price(extra);
      if (signedIn && cost !== undefined && extra !== 'heart') {
        via.push('points');
        prices[extra] = cost;
      }
      rewards[extra] = via;
    }
    send({ type: 'hello', rewards, prices });
  }

  /** Leaving a Classic run: pay what the run reached, once. Returns true when a result was sent (the result screen takes over). */
  function bankRun(): boolean {
    const progress = run.current;
    if (done.current || !session || session.mode !== 'classic' || !progress || progress.score <= 0) return false;
    done.current = true;
    onFinish({
      gameId: GAME_ID,
      mode: session.mode,
      score: progress.score,
      durationMs: Math.max(0, Math.round(progress.seconds * 1000)),
      finishedAt: new Date().toISOString(),
    });
    return true;
  }

  function answer(send: SendToGame, reward: string, via: string, granted: boolean) {
    send({ type: 'reward-result', reward, via, granted });
  }

  function onRequest(message: GameMessage, send: SendToGame) {
    const reward = String(message.reward);
    const via = String(message.via);
    if (!EXTRAS.includes(reward as Extra)) return answer(send, reward, via, false);
    if (via === 'ad') return setAd({ reward: reward as Extra, send });
    if (via === 'points' && signedIn && reward !== 'heart') {
      spendGameItem(GAME_ID, reward)
        .then(() => answer(send, reward, via, true))
        .catch(() => answer(send, reward, via, false));
      return;
    }
    answer(send, reward, via, false);
  }

  return (
    <>
      <GameFrame
        src={`/games/fuse.html?embed=1&mode=${session.mode}`}
        title="Fuse"
        progress={PROGRESS}
        onLoad={(send) => void sendHello(send)}
        onLeave={() => { if (!bankRun()) onExit(); }}
        onMessage={(message, send) => {
          if (message.type === 'exit') return bankRun() ? undefined : onExit();
          if (message.type === 'progress') {
            run.current = { score: Math.max(0, Math.round(Number(message.score) || 0)), seconds: Math.max(0, Number(message.seconds) || 0) };
            if (signedIn && typeof message.level === 'number') void logLevelPass(GAME_ID, message.level, String(message.help ?? 'none'), Number(message.fails) || 0);
            return;
          }
          if (message.type === 'request-reward') return onRequest(message, send);
          if (message.type !== 'finish' || done.current) return;
          done.current = true;
          run.current = null;
          onFinish({
            gameId: GAME_ID,
            mode: session.mode,
            score: Math.max(0, Math.round(Number(message.score) || 0)),
            durationMs: Math.max(0, Math.round((Number(message.seconds) || 0) * 1000)),
            finishedAt: new Date().toISOString(),
            attemptId: session.attemptId,
          });
        }}
      />
      {ad && (
        <RewardAdGate
          title={ad.reward === 'heart' ? 'Watch to get a heart' : ad.reward === 'bombs' ? 'Watch to get a Bomb' : 'Watch to get +3 moves'}
          onDone={() => {
            answer(ad.send, ad.reward, 'ad', true);
            setAd(null);
          }}
          onCancel={() => {
            answer(ad.send, ad.reward, 'ad', false);
            setAd(null);
          }}
        />
      )}
    </>
  );
}
