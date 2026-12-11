import { useEffect, useState } from 'react';
import { useAuth } from '../../features/authentication';
import { previewAttempt, startAttempt } from '../../features/points';
import { playTap } from '../../services/sound';
import { Button } from '../../shared/components';
import { useGameArt } from '../../features/gameart';
import { pictureUrl } from '../../services/pictures';
import { AdSlot } from '../../features/ads';
import { RetryPicker } from './RetryPicker';
import './games-embed.css';

export interface ChooserMode {
  /** Must match the mode in the admin's game rules. */
  id: string;
  label: string;
  description: string;
  /** A once-a-day challenge: the first try is free, more tries cost Crumb Points. Needs an account. */
  daily?: boolean;
}

interface ModeChooserProps {
  gameId: string;
  modes: ChooserMode[];
  /** For a daily challenge, attemptId is the try the server just started. */
  onStart: (mode: string, attemptId?: string) => void;
}

/** The screen before a game starts: pick a mode. For daily challenges it shows what the try costs and starts it on the server. */
export function ModeChooser({ gameId, modes, onStart }: ModeChooserProps) {
  const { status } = useAuth();
  const signedIn = status === 'signed-in';
  const [previews, setPreviews] = useState<Record<string, { cost: number; tries: number }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    for (const mode of modes) {
      if (!mode.daily) continue;
      void previewAttempt(gameId, mode.id)
        .then((p) => {
          if (active) setPreviews((prev) => ({ ...prev, [mode.id]: { cost: p.cost, tries: p.tries } }));
        })
        .catch((err: unknown) => console.error('[games] preview', err));
    }
    return () => {
      active = false;
    };
  }, [gameId, modes, signedIn]);

  async function start(mode: ChooserMode) {
    playTap();
    setError(null);
    if (!mode.daily) return onStart(mode.id);
    setBusy(mode.id);
    try {
      const { attemptId } = await startAttempt(gameId, mode.id);
      onStart(mode.id, attemptId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setBusy(null);
    }
  }

  const art = useGameArt();
  const cover = art[gameId];
  const twoUp = modes.length === 2;

  return (
    <div className="mode-chooser">
      {cover && (
        <div className="game-hub">
          <img className="game-hub__cover" src={pictureUrl(cover)} alt="" loading="lazy" decoding="async" />
        </div>
      )}
      <div className={`mode-grid${twoUp ? ' mode-grid--two' : ''}`}>
        {modes.map((mode) => {
          const preview = previews[mode.id];
          const needsPicker = !!(mode.daily && signedIn && preview && preview.tries > 0);
          return (
            <section key={mode.id} className={`mode-card ${mode.daily ? 'mode-card--daily' : 'mode-card--classic'}${needsPicker ? ' mode-card--wide' : ''}`}>
              <span className="mode-card__tag">{mode.daily ? 'Daily challenge' : 'Play anytime'}</span>
              <h3>{mode.label}</h3>
              {mode.daily && signedIn && preview && <strong className="mode-card__status">{preview.tries === 0 ? 'Free try today' : 'Tried today'}</strong>}
              <p>{mode.description}</p>
              {mode.daily && !signedIn ? (
                <Button to="/profile">Sign in to play</Button>
              ) : needsPicker ? (
                <RetryPicker gameId={gameId} mode={mode.id} onStart={(attemptId) => onStart(mode.id, attemptId)} />
              ) : (
                <Button disabled={busy !== null} onClick={() => void start(mode)}>
                  {busy === mode.id ? 'Starting…' : mode.daily ? 'Play today' : 'Play'}
                </Button>
              )}
            </section>
          );
        })}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <AdSlot />
    </div>
  );
}
