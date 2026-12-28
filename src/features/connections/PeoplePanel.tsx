import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { EmptyState, Loading } from '../../shared/components';
import { SpreadSection } from '../spread/SpreadSection';
import { listConnections, searchPeople } from './connectionsService';
import type { PersonRow } from './connectionsService';
import './connections.css';

function Person({ p, onOpen }: { p: PersonRow; onOpen: (id: string) => void }) {
  return (
    <li>
      <button type="button" className="cn-row" onClick={() => onOpen(p.userId)}>
        <span className="sp-avatar">{p.avatarUrl ? <img src={p.avatarUrl} alt="" loading="lazy" /> : p.username.charAt(0).toUpperCase()}</span>
        <span className="cn-row__name">{p.username}</span>
        {p.connected && <span className="cn-row__tag">Connected</span>}
      </button>
    </li>
  );
}

/** Someone's page, full screen over your profile. Back closes it. */
function PersonOverlay({ id, onClose }: { id: string; onClose: () => void }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return createPortal(<div className="cn-over"><SpreadSection start="mine" startPerson={id} onExit={onClose} /></div>, document.body);
}

/** Your connections, and a search box to find anyone by nickname. */
export function PeoplePanel({ mode, autoFocus = false }: { mode: 'connections' | 'search'; autoFocus?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const [list, setList] = useState<PersonRow[] | null>(null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<PersonRow[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (mode !== 'connections') return;
    let on = true;
    listConnections().then((r) => on && setList(r), () => on && setList([]));
    return () => { on = false; };
  }, [mode]);

  useEffect(() => {
    if (mode !== 'search') return;
    const text = q.trim();
    if (text.length < 2) { setFound(null); setError(''); return; }
    let on = true;
    const t = window.setTimeout(() => {
      searchPeople(text).then((r) => { if (on) { setFound(r); setError(''); } }, () => { if (on) setError('Search is not ready yet.'); });
    }, 300);
    return () => { on = false; window.clearTimeout(t); };
  }, [q, mode]);

  return (
    <div className="cn">
      {mode === 'connections' && (
        list === null ? <Loading label="Loading connections" /> :
        list.length === 0 ? <EmptyState title="No connections yet">You connect with people by doing things together: playing a Play Together match, or going to an event someone shared with you.</EmptyState> :
        <>
          <p className="text-secondary text-small">Only you can see this list. Tap a person to open their page.</p>
          <ul className="cn-list">{list.map((p) => <Person key={p.userId} p={p} onOpen={setOpen} />)}</ul>
        </>
      )}
      {mode === 'search' && (
        <>
          <label className="cn-search">
            <span className="visually-hidden">Search by nickname</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by nickname" autoFocus={autoFocus} autoCapitalize="none" autoComplete="off" maxLength={30} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {q.trim().length > 0 && q.trim().length < 2 && <p className="text-secondary text-small">Type at least 2 letters.</p>}
          {found && found.length === 0 && <p className="text-secondary">Nobody found with that nickname.</p>}
          {found && found.length > 0 && <ul className="cn-list">{found.map((p) => <Person key={p.userId} p={p} onOpen={setOpen} />)}</ul>}
        </>
      )}
      {open && <PersonOverlay id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
