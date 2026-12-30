import { useEffect, useState } from 'react';
import { Button, SelectField } from '../../shared/components';
import { toast } from '../../shared/toast';
import { getMySchoolId, listSchools, setMySchool } from './schoolsService';
import type { School } from './schoolsService';

/** Pick the school you study at. Only you see it. It decides which campus places Discover shows you. */
export function SchoolPicker({ onSaved }: { onSaved?: () => void }) {
  const [schools, setSchools] = useState<School[] | null>(null);
  const [value, setValue] = useState('pick');
  const [saved, setSaved] = useState('pick');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    void Promise.all([listSchools(), getMySchoolId()]).then(([l, m]) => { if (!on) return; setSchools(l); setValue(m ?? 'pick'); setSaved(m ?? 'pick'); });
    return () => { on = false; };
  }, []);
  if (!schools) return null;
  if (schools.length === 0) return <p className="text-secondary">No schools are listed yet.</p>;
  async function save() {
    setBusy(true);
    try { await setMySchool(value === 'none' || value === 'pick' ? null : value); setSaved(value); toast('School saved', 'ok'); onSaved?.(); } catch (e) { toast(e instanceof Error ? e.message : 'Could not save that.', 'bad'); }
    setBusy(false);
  }
  return (
    <div className="sch">
      <SelectField label="Your school" value={value} onChange={(e) => setValue(e.target.value)} hint="Only you can see this. You will see the places near your school, and general Enugu places.">
        {value === 'pick' && <option value="pick" disabled>Choose your school</option>}
        {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        <option value="none">None of these</option>
      </SelectField>
      {value !== saved && value !== 'pick' && <Button disabled={busy} onClick={() => void save()}>Save</Button>}
    </div>
  );
}
