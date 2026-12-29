import { useCallback, useEffect, useState } from 'react';
import { Button, TextField } from '../../shared/components';
import { toast } from '../../shared/toast';
import { ownerSaveSchool, ownerSchools } from './schoolsService';
import type { OwnerSchool } from './schoolsService';

/** Owner only: the list of schools students can pick. A school is switched off, never deleted. */
export function SchoolsAdmin() {
  const [list, setList] = useState<OwnerSchool[] | null>(null);
  const [name, setName] = useState('');
  const load = useCallback(() => { ownerSchools().then(setList, () => setList([])); }, []);
  useEffect(() => { load(); }, [load]);
  async function run(fn: () => Promise<void>, ok: string) { try { await fn(); toast(ok, 'ok'); load(); } catch (e) { toast(e instanceof Error ? e.message : 'Could not save that.', 'bad'); } }
  return (
    <details className="form-more">
      <summary>Schools ({list?.filter((s) => s.active).length ?? 0} on)</summary>
      <div className="form-more__body">
        <p className="text-secondary text-small">Students pick one. Each place can belong to a school, or to none (general Enugu).</p>
        {list?.map((s) => (
          <div key={s.id} className="adm-pair">
            <span><strong>{s.name}</strong><br /><span className="text-secondary text-small">{s.students} students, {s.places} places{s.active ? '' : ' (off)'}</span></span>
            <Button variant="secondary" onClick={() => void run(() => ownerSaveSchool(s.id, s.name, !s.active), s.active ? 'Switched off' : 'Switched on')}>{s.active ? 'Switch off' : 'Switch on'}</Button>
          </div>
        ))}
        <TextField label="Add a school" value={name} onChange={(e) => setName(e.target.value)} maxLength={90} />
        <Button disabled={name.trim().length < 2} onClick={() => void run(async () => { await ownerSaveSchool(null, name, true); setName(''); }, 'School added')}>Add school</Button>
      </div>
    </details>
  );
}
