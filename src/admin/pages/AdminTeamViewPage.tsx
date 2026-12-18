import { useEffect, useState } from 'react';
import { supabase } from '../../services/database';
import { Card, EmptyState, Loading } from '../../shared/components';

interface Member { username: string; role: 'admin' | 'editor' | 'owner'; since: string | null }
const roleName = { admin: 'Admin', editor: 'Content editor', owner: 'Owner' } as const;
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** For admins and content editors: who else is on the team. The owner's own account is never listed, and no emails are shown. */
export function AdminTeamViewPage() {
  const [members, setMembers] = useState<Member[] | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!supabase) { setMembers([]); return; }
      const { data, error } = await supabase.rpc('admin_team_public');
      if (alive) setMembers(error ? [] : ((data as Member[] | null) ?? []));
    })();
    return () => { alive = false; };
  }, []);
  if (members === null) return <Loading label="Loading the team" />;
  return (
    <section aria-labelledby="team-view-heading" className="badges-admin">
      <div>
        <h1 id="team-view-heading">The team</h1>
        <p className="text-secondary">Everyone who looks after Snacktic with you.</p>
      </div>
      {members.length === 0 ? <EmptyState title="No one to show yet" /> : (
        <ul className="badges-admin__list">
          {members.map((m) => (
            <li key={m.username}>
              <Card><strong>{m.username}</strong> <span className="text-secondary">· {roleName[m.role]}{m.since ? ` since ${dateFormat.format(new Date(m.since))}` : ''}</span></Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
