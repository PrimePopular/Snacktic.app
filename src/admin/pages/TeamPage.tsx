import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { listBadgeHolders } from '../../features/badges';
import { supabase } from '../../services/database';
import { Button, EmptyState, Loading, TextField } from '../../shared/components';
import type { StudentRow } from '../admin.types';

type LoadState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; team: StudentRow[] };

interface Row {
  id: string;
  username: string;
  full_name: string | null;
  email: string;
  joined_at: string;
  last_sign_in_at: string | null;
  role: string;
}

/** Owner only. Give or take away helper-admin access by email. The database enforces who may do this. */
export function TeamPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    setState({ kind: 'loading' });
    try {
      const { data, error } = await client.rpc('admin_list_students');
      if (error) {
        console.error('[admin] team', error.message);
        setState({ kind: 'error', message: 'Could not load the team. Make sure the latest database updates have been run.' });
        return;
      }
      const team = ((data ?? []) as Row[])
        .filter((r) => r.role !== 'student')
        .map((r) => ({
          id: r.id,
          username: r.username,
          fullName: r.full_name ?? '',
          email: r.email,
          phone: '',
          suspended: false,
          joinedAt: r.joined_at,
          lastSignInAt: r.last_sign_in_at,
          role: r.role,
        }));
      setState({ kind: 'ready', team });
    } catch (error) {
      console.error('[admin] team', error);
      setState({ kind: 'error', message: "Can't reach the database. Check your connection." });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function setRole(targetEmail: string, role: 'admin' | 'editor' | 'student') {
    const client = supabase;
    if (!client) return;
    setBusy(true);
    setMessage(null);
    try {
      const { data, error } = await client.rpc('owner_set_role', { p_email: targetEmail, p_role: role });
      if (error) {
        console.error('[admin] set role', error.message);
        setMessage({ kind: 'error', text: error.message });
      } else {
        let badgeMade = role === 'student';
        if (role !== 'student') {
          try {
            badgeMade = (await listBadgeHolders()).some((h) => h.user === data && (h.badge === 'Admin' || h.badge === 'Content editor'));
          } catch {
            badgeMade = false;
          }
        }
        if (!badgeMade) {
          setMessage({ kind: 'error', text: `${data} now has the access, but no badge was made for it. Run supabase/064, 065 and 066 in the Supabase SQL editor (in that order), then try again.` });
          await load();
          setBusy(false);
          return;
        }
        setMessage({
          kind: 'ok',
          text: role === 'admin' ? `${data} was offered the Admin badge. Admin access starts when they claim it (within 3 days).` : role === 'editor' ? `${data} was offered the Content editor badge. Access starts when they claim it (within 3 days).` : `${data} no longer has admin access.`,
        });
        if (role !== 'student') setEmail('');
        await load();
      }
    } catch (error) {
      console.error('[admin] set role', error);
      setMessage({ kind: 'error', text: "Can't reach the database. Check your connection." });
    }
    setBusy(false);
  }

  function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setMessage({ kind: 'error', text: 'Enter a valid email address.' });
      return;
    }
    void setRole(email.trim(), 'admin');
  }

  return (
    <section aria-labelledby="team-heading" className="team">
      <div>
        <h1 id="team-heading">Team</h1>
        <p className="text-secondary">
          Admins can manage content such as announcements, events and Billboards, and see more of the app. Content editors can manage only Announcements, Billboards and Events. Neither can see students or change points. Each is a badge: the person claims it in the app, and has 3 days to do so.
        </p>
      </div>

      <form className="team__add" onSubmit={handleAdd} noValidate>
        <TextField
          label="Give admin access"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint="They must already have a Snacktic account. Type the email they signed up with."
          autoComplete="off"
        />
        <Button type="submit" disabled={busy || !email.trim()}>
          Make admin
        </Button>
        <Button variant="secondary" disabled={busy || !email.trim()} onClick={() => void setRole(email.trim(), 'editor')}>
          Make content editor
        </Button>
      </form>

      {message && (
        <p className={message.kind === 'ok' ? 'form-notice' : 'form-error'} role={message.kind === 'ok' ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}

      {state.kind === 'loading' && <Loading label="Loading team" />}
      {state.kind === 'error' && (
        <EmptyState title="We couldn't load the team" action={<Button onClick={() => void load()}>Try again</Button>}>
          {state.message}
        </EmptyState>
      )}
      {state.kind === 'ready' && (
        <ul className="team__list">
          {state.team.map((member) => (
            <li key={member.id} className="team__member">
              <div>
                <p className="team__name">
                  {member.username} <span className="badge badge--small">{member.role}</span>
                </p>
                <p className="text-secondary text-small">{member.email}</p>
              </div>
              {(member.role === 'admin' || member.role === 'editor') && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Remove ${member.role === 'editor' ? 'editor' : 'admin'} access for ${member.username}?`)) void setRole(member.email, 'student');
                  }}
                >
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
