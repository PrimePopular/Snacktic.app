import { useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { Card } from '../../shared/components';
import { SchoolPicker } from './SchoolPicker';
import { getMySchoolId, listSchools } from './schoolsService';

/** Shown above Places until the student picks a school. Without one, only general Enugu places are shown. */
export function SchoolPrompt({ onSaved }: { onSaved: () => void }) {
  const { status } = useAuth();
  const [need, setNeed] = useState(false);
  useEffect(() => {
    let on = true;
    if (status !== 'signed-in') { setNeed(false); return undefined; }
    void Promise.all([getMySchoolId(), listSchools()]).then(([m, l]) => { if (on) setNeed(m === null && l.length > 0); });
    return () => { on = false; };
  }, [status]);
  if (status !== 'signed-in') return <p className="text-secondary text-small">Sign in and pick your school to see the places near it. For now, these are general Enugu places.</p>;
  if (!need) return null;
  return (
    <Card>
      <h2>Which school are you at?</h2>
      <p className="text-secondary">Pick it to see the places near your campus. Until then you see general Enugu places.</p>
      <SchoolPicker onSaved={() => { setNeed(false); onSaved(); }} />
    </Card>
  );
}
