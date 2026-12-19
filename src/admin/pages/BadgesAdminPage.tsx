import '../../features/badges/badges.css';
import { useCallback, useEffect, useState } from 'react';
import { ABILITY_LABELS, grantBadge, listBadgeActivity, listBadgeHolders, listBadgeTypes, reclaimBadge, saveBadgeType } from '../../features/badges';
import type { BadgeActivityRow, BadgeHolder, BadgeType } from '../../features/badges';
import { Medal } from '../../features/gallery';
import { Button, Card, Loading, TextField } from '../../shared/components';

type Draft = Omit<BadgeType, 'id' | 'held'>;
const blank: Draft = { slug: '', name: '', description: '', emoji: '🏅', color: '#f28c28', grantsRole: null, abilities: [], maxSupply: null, transferable: true, reclaimable: false, lockDays: 100, requirementNote: '', active: true };
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Owner only. Badge types and their abilities, giving a badge to someone, taking one back, and what holders have done with them. */
export function BadgesAdminPage() {
  const [types, setTypes] = useState<BadgeType[] | null>(null);
  const [holders, setHolders] = useState<BadgeHolder[]>([]);
  const [activity, setActivity] = useState<BadgeActivityRow[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [limitText, setLimitText] = useState('');
  const [giveType, setGiveType] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, h, a] = await Promise.all([listBadgeTypes(), listBadgeHolders(), listBadgeActivity()]);
      setTypes(t); setHolders(h); setActivity(a);
      setGiveType((cur) => cur || t[0]?.id || '');
    } catch (error) {
      console.error('[admin] badges', error);
      setTypes([]);
      setMessage({ ok: false, text: 'Could not load badges. Run supabase/064_special_badges.sql first.' });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text: done });
      await load();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Something went wrong.' });
    }
    setBusy(false);
  }

  function edit(t: BadgeType | null) {
    if (t) { const { id: _id, held: _held, ...rest } = t; void _id; void _held; setDraft(rest); setLimitText(t.maxSupply ? String(t.maxSupply) : ''); }
    else { setDraft({ ...blank }); setLimitText(''); }
  }
  function toggleAbility(a: string) {
    setDraft((d) => d && ({ ...d, abilities: d.abilities.includes(a) ? d.abilities.filter((x) => x !== a) : [...d.abilities, a] }));
  }

  if (types === null) return <Loading label="Loading badges" />;

  return (
    <section className="badges-admin" aria-labelledby="badges-heading">
      <div>
        <h1 id="badges-heading">Special badges</h1>
        <p className="text-secondary">
          A badge carries abilities. Give one to a person by email or username and it pops up on their phone to claim. If they do not claim it in 3 days, it goes back to you. Admin and Helper badges give the matching admin access.
          Badges can be passed on (with a lock before they can move again); only you can take back the ones marked takeback.
        </p>
      </div>
      {message && <p className={message.ok ? 'form-notice' : 'form-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}

      <Card>
        <h2>Give a badge</h2>
        <div className="badges-admin__row">
          <label className="field">
            <span className="field__label">Badge</span>
            <select className="field__input" value={giveType} onChange={(e) => setGiveType(e.target.value)}>
              {types.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.emoji} {t.name}{t.maxSupply ? ` (${t.held}/${t.maxSupply})` : ''}</option>)}
            </select>
          </label>
          <TextField label="Their email or username" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          <Button disabled={busy || !giveType || !email.trim()} onClick={() => void run(async () => { const n = await grantBadge(giveType, email.trim()); setEmail(''); setMessage({ ok: true, text: `Offered to ${n}. It pops up on their screen to claim.` }); }, '')}>Give badge</Button>
        </div>
      </Card>

      <h2>Badge types</h2>
      {types.map((t) => (
        <Card key={t.id} className="badges-admin__type">
          <div className="badges-admin__head">
            <Medal emoji={t.emoji} color={t.color} seed={t.slug} size={44} label={t.name} />
            <div>
              <strong>{t.name}</strong> {!t.active && <span className="badge">Off</span>}
              <p className="text-secondary text-small">{t.held}{t.maxSupply ? ` of ${t.maxSupply}` : ''} given out · {t.transferable ? `passes on (${t.lockDays}-day lock)` : 'cannot be passed on'} · {t.reclaimable ? 'you can take it back' : 'cannot be taken back'}</p>
              <p className="text-secondary text-small">{t.grantsRole ? `Gives ${t.grantsRole === 'admin' ? 'admin' : 'content editor'} access. ` : ''}{t.abilities.length ? 'Abilities: ' + t.abilities.map((a) => ABILITY_LABELS[a] ?? a).join(', ') : 'No extra abilities'}</p>
              {t.requirementNote && <p className="text-secondary text-small">Only you see this: {t.requirementNote}</p>}
            </div>
          </div>
          <Button variant="secondary" onClick={() => edit(t)}>Edit</Button>
        </Card>
      ))}
      <Button variant="secondary" onClick={() => edit(null)}>New badge type</Button>

      {draft && (
        <Card>
          <h2>{draft.slug && types.some((t) => t.slug === draft.slug) ? 'Edit badge' : 'New badge'}</h2>
          <div className="badges-admin__form">
            <TextField label="Short id (made from the name)" value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-') })} />
            <TextField label="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value, slug: types.some((t) => t.slug === draft.slug) ? draft.slug : e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })} />
            <TextField label="What it is (people see this)" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            <TextField label="Symbol" value={draft.emoji} onChange={(e) => setDraft({ ...draft, emoji: e.target.value })} />
            <TextField label="Colour (like #f28c28)" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} />
            <TextField label="Limit (empty = no limit)" inputMode="numeric" value={limitText} onChange={(e) => setLimitText(e.target.value.replace(/\D/g, ''))} hint="Once set, it cannot go below how many are already given out." />
            <TextField label="Lock days after passing on" inputMode="numeric" value={String(draft.lockDays)} onChange={(e) => setDraft({ ...draft, lockDays: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
            <TextField label="How it is earned (only you see this)" value={draft.requirementNote} onChange={(e) => setDraft({ ...draft, requirementNote: e.target.value })} />
            <label className="field">
              <span className="field__label">Access it gives</span>
              <select className="field__input" value={draft.grantsRole ?? ''} onChange={(e) => setDraft({ ...draft, grantsRole: (e.target.value || null) as Draft['grantsRole'] })}>
                <option value="">None</option>
                <option value="editor">Content editor (Billboards and Events)</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <fieldset className="badges-admin__abilities">
              <legend>Abilities</legend>
              {Object.entries(ABILITY_LABELS).map(([key, label]) => (
                <label key={key} className="checkbox"><input type="checkbox" checked={draft.abilities.includes(key)} onChange={() => toggleAbility(key)} /> {label}</label>
              ))}
            </fieldset>
            <label className="checkbox"><input type="checkbox" checked={draft.transferable} onChange={(e) => setDraft({ ...draft, transferable: e.target.checked })} /> Can be passed on</label>
            <label className="checkbox"><input type="checkbox" checked={draft.reclaimable} onChange={(e) => setDraft({ ...draft, reclaimable: e.target.checked })} /> You can take it back</label>
            <label className="checkbox"><input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> On</label>
          </div>
          <div className="badges-admin__row">
            <Button disabled={busy || !draft.slug || !draft.name} onClick={() => void run(async () => { await saveBadgeType({ ...draft, maxSupply: limitText ? Number(limitText) : null }); setDraft(null); }, 'Saved.')}>Save</Button>
            <Button variant="secondary" onClick={() => setDraft(null)}>Close</Button>
          </div>
        </Card>
      )}

      <h2>Who holds what</h2>
      {holders.length === 0 ? <p className="text-secondary">No one yet.</p> : (
        <ul className="badges-admin__list">
          {holders.map((h) => (
            <li key={h.id}>
              <span>{h.emoji} <strong>{h.badge}</strong> #{h.serial} — {h.user} <span className="text-secondary">({h.status === 'offered' ? 'waiting to claim until ' + (h.expiresAt ? dateFormat.format(new Date(h.expiresAt)) : '') : 'since ' + dateFormat.format(new Date(h.since))}{h.lockedUntil && Date.parse(h.lockedUntil) > Date.now() ? ', locked' : ''})</span></span>
              {h.reclaimable && <Button variant="secondary" disabled={busy} onClick={() => { if (window.confirm(`Take the ${h.badge} badge back from ${h.user}?`)) void run(() => reclaimBadge(h.id), 'Taken back.'); }}>Take back</Button>}
            </li>
          ))}
        </ul>
      )}

      <h2>Badge activity</h2>
      {activity.length === 0 ? <p className="text-secondary">Nothing yet. This fills in as holders use what their badges let them do.</p> : (
        <ul className="badges-admin__list">
          {activity.map((a, i) => (
            <li key={i}><span><strong>{a.user ?? 'Someone'}</strong> · {a.badge ?? ''} · {ABILITY_LABELS[a.ability] ?? a.ability}{a.note ? ` — ${a.note}` : ''} <span className="text-secondary">{dateFormat.format(new Date(a.at))}</span></span></li>
          ))}
        </ul>
      )}
    </section>
  );
}
