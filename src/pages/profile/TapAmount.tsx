import { useEffect, useState } from 'react';
import { useAuth, isAdminRole } from '../../features/authentication';
import { getMyTap, setMyTap } from '../../features/spread';

const CHOICES = [1, 2, 3, 5, 10];

/** How many points one tap on a post gives. Students pick 1 to 10; the team can type any number. */
export function TapAmount() {
  const { profile } = useAuth();
  const [n, setN] = useState<number | null>(null);
  const [custom, setCustom] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { void getMyTap().then(setN); }, []);

  async function pick(v: number) {
    setMsg('');
    try { setN(await setMyTap(v)); } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save.'); }
  }
  const team = !!profile && isAdminRole(profile.role);
  return (
    <div className="pf-tapamount">
      <p className="text-secondary text-small">Each time you tap the coin on a post, this many points move from you to the person who wrote it. It is a transfer: nothing new is created.</p>
      <div className="sp-tap" role="group" aria-label="Points per tap">
        {CHOICES.map((c) => <button key={c} type="button" aria-pressed={n === c} onClick={() => void pick(c)}>{c}</button>)}
      </div>
      {team && (
        <div className="sp-tap">
          <input type="number" min={1} value={custom} placeholder="Any amount" aria-label="Custom points per tap" onChange={(e) => setCustom(e.target.value)} />
          <button type="button" onClick={() => void pick(Number(custom) || 1)}>Set</button>
        </div>
      )}
      {n !== null && !CHOICES.includes(n) && <p>Now: <strong>{n}</strong> per tap</p>}
      {msg && <p className="form-error" role="alert">{msg}</p>}
    </div>
  );
}
