import { useEffect, useState } from 'react';
import { CheckboxField } from '../../shared/components';
import { toast } from '../../shared/toast';
import { getSearchHidden, setSearchHidden } from './connectionsService';

/** One switch: stay out of "Find people". People you are connected to can still open your page from their list. */
export function SearchPrivacy() {
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void getSearchHidden().then(setHidden); }, []);
  async function change(next: boolean) {
    setBusy(true);
    try { await setSearchHidden(next); setHidden(next); toast(next ? 'You are hidden from search' : 'People can find you by nickname', 'ok'); } catch (e) { toast(e instanceof Error ? e.message : 'Could not save that.', 'bad'); }
    setBusy(false);
  }
  return (
    <CheckboxField checked={hidden} disabled={busy} onChange={(e) => void change(e.target.checked)}>
      Hide me from people search
    </CheckboxField>
  );
}
