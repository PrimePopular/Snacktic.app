import { useCallback, useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import { classicGames } from '../../games/registry';
import { getGameArt, removeGameArt, saveGameArt } from '../../features/gameart';
import { pictureUrl } from '../../services/pictures';
import { Button, Card, Loading } from '../../shared/components';

/** One picture per game. It shows on the Games page and in the app tour, so every game card looks the same size and tidy. */
export function GameArtPage() {
  const [art, setArt] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => setArt(await getGameArt(true)), []);
  useEffect(() => {
    void load();
  }, [load]);

  async function pick(gameId: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(gameId);
    setNote(null);
    try {
      await saveGameArt(gameId, file, art?.[gameId]);
      await load();
      setNote({ ok: true, text: 'Picture saved.' });
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? `${e.message}. Has supabase/037 been run?` : 'Something went wrong.' });
    }
    setBusy(null);
  }

  async function remove(gameId: string) {
    const path = art?.[gameId];
    if (!path) return;
    setBusy(gameId);
    setNote(null);
    try {
      await removeGameArt(gameId, path);
      await load();
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Something went wrong.' });
    }
    setBusy(null);
  }

  return (
    <section aria-labelledby="ga-heading" className="ann">
      <h1 id="ga-heading">Game pictures</h1>
      <p className="text-secondary">Upload one picture for each game. Use a landscape picture (about 4 by 3) so every card looks the same. It shows on the Games page and in the app tour. Pictures are shrunk automatically.</p>
      {note && (
        <p className={note.ok ? 'form-notice' : 'form-error'} role={note.ok ? 'status' : 'alert'}>
          {note.text}
        </p>
      )}
      {!art ? (
        <Loading label="Loading" />
      ) : (
        <ul className="ann__list">
          {classicGames.map((g) => (
            <li key={g.id}>
              <Card as="article" className="ann__item">
                <h2>{g.title}</h2>
                {art[g.id] ? <img className="picture-thumb" src={pictureUrl(art[g.id])} alt={`${g.title} picture`} /> : <p className="text-secondary text-small">No picture yet. The card shows a plain picture.</p>}
                <div className="ann__actions">
                  <label className="btn btn--secondary picture-pick">
                    {busy === g.id ? 'Saving…' : art[g.id] ? 'Replace picture' : 'Upload picture'}
                    <input type="file" accept="image/*" className="visually-hidden" disabled={busy !== null} onChange={(e) => void pick(g.id, e)} />
                  </label>
                  {art[g.id] && (
                    <Button variant="ghost" disabled={busy !== null} onClick={() => void remove(g.id)}>
                      Remove
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
