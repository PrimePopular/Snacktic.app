import { useCallback, useEffect, useState } from 'react';
import { DUO_SETTINGS, getDuoSettings, setDuoSetting } from '../../features/duo';
import { addGalleryTestGame, deleteGalleryGame, listBadgeCounts, listGalleryGames, resetMyGalleryProgress, saveGalleryGame, setGalleryActive } from '../../features/gallery';
import type { GalleryGame } from '../../features/gallery';
import { Button, Card, EmptyState, Loading, TextField } from '../../shared/components';

interface FormState { id: string; title: string; summary: string; file: string; levels: string; difficulty: GalleryGame['difficulty']; points: string; badge: string; emoji: string; color: string; limit: string }
const empty: FormState = { id: '', title: '', summary: '', file: '', levels: '10', difficulty: 'easy', points: '5', badge: '', emoji: '🏅', color: '#f28c28', limit: '' };

/** Game gallery admin: add a game, switch it off (disconnect), remove it, or try the built-in 10-level test game. */
export function GalleryAdminPage() {
  const [games, setGames] = useState<GalleryGame[] | null>(null);
  const [form, setForm] = useState<FormState>(empty);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [duo, setDuo] = useState<Record<string, string>>({});
  useEffect(() => { void getDuoSettings().then((v) => setDuo(Object.fromEntries(Object.entries(v).map(([k, n]) => [k, String(n)])))); }, []);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const load = useCallback(async () => {
    setGames(await listGalleryGames(true));
    setCounts(await listBadgeCounts());
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await load();
      setMessage({ kind: 'ok', text: success });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
    }
  }

  function edit(g: GalleryGame) {
    setForm({ id: g.id, title: g.title, summary: g.summary, file: g.file, levels: String(g.levels), difficulty: g.difficulty, points: String(g.completionPoints), badge: g.badgeName, emoji: g.badgeEmoji, color: g.badgeColor, limit: g.badgeLimit ? String(g.badgeLimit) : '' });
    setFormOpen(true);
  }

  if (games === null) return <Loading label="Loading the gallery" />;

  return (
    <div className="admin-page">
      <h1>Game gallery</h1>
      <p className="text-secondary">Games students complete level by level for points and a badge. Switch a game off to hide it at once, or remove it for good. Nothing needs an app update.</p>
      {message && <p role="status" className={message.kind === 'ok' ? 'text-success' : 'text-error'}>{message.text}</p>}

      <div className="admin-row-actions">
        <Button disabled={busy} onClick={() => void run(addGalleryTestGame, 'The test game is in the gallery. Open Games to play it.')}>Add the test game</Button>
        <Button variant="secondary" onClick={() => { setForm(empty); setFormOpen(!formOpen); }}>{formOpen ? 'Close' : 'Add a game'}</Button>
      </div>

      {formOpen && (
        <Card>
          <h2>{form.id && games.some((g) => g.id === form.id) ? 'Change game' : 'Add a game'}</h2>
          <p className="text-small text-secondary">The game page must already be in the app's games folder (public/games). Type its file name, for example my-game.html. The game tells the app when each level is done.</p>
          <TextField label="Short id (letters, numbers, dashes)" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value.toLowerCase() })} />
          <TextField label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <TextField label="One line about it" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
          <TextField label="File name" value={form.file} onChange={(e) => setForm({ ...form, file: e.target.value.toLowerCase() })} />
          <TextField label="Number of levels" type="number" value={form.levels} onChange={(e) => setForm({ ...form, levels: e.target.value })} />
          <label className="field">
            <span className="field__label">Difficulty</span>
            <select className="field__input" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as GalleryGame['difficulty'] })}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>
          <TextField label="Points for finishing (0 to 200)" type="number" value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} />
          <TextField label="Badge name (shown on the profile)" value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} />
          <TextField label="Badge symbol (one emoji)" value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} />
          <TextField label="Most badges that can ever exist (leave empty for no limit)" type="number" value={form.limit} onChange={(e) => setForm({ ...form, limit: e.target.value })} />
          <p className="text-small text-secondary">Every badge gets its own number and code. Its shape is made automatically from the game, so each game's badge looks different. After the limit, finishing still gives points but no badge.</p>
          <label className="field">
            <span className="field__label">Badge colour</span>
            <input className="field__input" type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
          </label>
          <Button
            disabled={busy || !form.id || !form.title || !form.file}
            onClick={() => void run(async () => {
              await saveGalleryGame({ id: form.id.trim(), title: form.title, summary: form.summary, file: form.file.trim(), levels: Number(form.levels) || 1, difficulty: form.difficulty, completionPoints: Number(form.points) || 0, badgeName: form.badge, badgeEmoji: form.emoji || '🏅', badgeColor: form.color, badgeLimit: Number(form.limit) > 0 ? Math.floor(Number(form.limit)) : null, active: games.find((g) => g.id === form.id)?.active ?? true });
              setFormOpen(false);
            }, 'Saved.')}
          >
            Save game
          </Button>
        </Card>
      )}

      <Card>
        <h2>Play Together matches (Crumb Four)</h2>
        <p className="text-small text-secondary">Points and limits for matches between two students. Changes apply to the next match.</p>
        {DUO_SETTINGS.map((s) => (
          <TextField key={s.key} label={s.label} type="number" value={duo[s.key] ?? String(s.fallback)} onChange={(e) => setDuo({ ...duo, [s.key]: e.target.value })} />
        ))}
        <Button disabled={busy} onClick={() => void run(async () => { for (const s of DUO_SETTINGS) await setDuoSetting(s.key, Number(duo[s.key] ?? s.fallback)); }, 'Saved.')}>Save 2-player settings</Button>
      </Card>

      {games.length === 0 ? (
        <EmptyState title="No gallery games yet">Tap "Add the test game" to try it with 10 quick levels.</EmptyState>
      ) : (
        <ul className="admin-list">
          {games.map((g) => (
            <li key={g.id}>
              <Card>
                <h3>{g.title} {!g.active && <span className="badge">Switched off</span>}</h3>
                <p className="text-small text-secondary">{g.levels} levels · {g.difficulty} · {g.completionPoints} points{g.badgeName ? ` · badge "${g.badgeName}" (${counts[g.id] ?? 0} given${g.badgeLimit ? ` of ${g.badgeLimit}` : ''})` : ''} · your progress {g.levelReached}/{g.levels}</p>
                <div className="admin-row-actions">
                  <Button variant="secondary" disabled={busy} onClick={() => void run(() => setGalleryActive(g.id, !g.active), g.active ? 'Switched off. Students no longer see it.' : 'Switched on.')}>{g.active ? 'Switch off' : 'Switch on'}</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => edit(g)}>Change</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => void run(() => resetMyGalleryProgress(g.id), 'Your own progress on this game is cleared, so you can test the badge again. (Points you already got stay.)')}>Reset my progress</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => { if (window.confirm(`Remove "${g.title}" for good? Everyone's progress on it is deleted.`)) void run(() => deleteGalleryGame(g.id), 'Removed.'); }}>Remove</Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
