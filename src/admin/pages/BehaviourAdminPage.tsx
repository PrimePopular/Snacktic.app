import { useEffect, useState } from 'react';
import { supabase } from '../../services/database';
import { Button, Card, EmptyState, Loading } from '../../shared/components';
import { downloadCsv } from '../csv';

interface Row { name: string; people: number; seconds?: number; total?: number; plays?: number }
interface Report {
  from: string; to: string; activePeople: number; students: number; vendors: number; returning5: number; outliers: number;
  notifPeople: number; notifTaps: number; sections: Row[]; opened: Row[]; games: Row[]; interests: Row[]; daily: { day: string; people: number }[];
}
const RANGES = [{ days: 7, label: 'Last 7 days' }, { days: 30, label: 'Last 30 days' }, { days: 90, label: 'Last 90 days' }];
const iso = (d: Date) => d.toLocaleDateString('en-CA');
const nice = (n: string) => (n.startsWith('cat:') ? `Category ${n.slice(4)}` : n.charAt(0).toUpperCase() + n.slice(1));
const mins = (s: number) => (s >= 3600 ? `${(s / 3600).toFixed(1)} h` : `${Math.round(s / 60)} min`);

function Bars({ rows, value, unit }: { rows: Row[]; value: (r: Row) => number; unit: (n: number) => string }) {
  const peak = Math.max(1, ...rows.map(value));
  if (rows.length === 0) return <p className="text-secondary text-small">Nothing yet.</p>;
  return (
    <ul className="behaviour__bars">
      {rows.slice(0, 10).map((r) => (
        <li key={r.name}>
          <span className="behaviour__name">{nice(r.name)}</span>
          <span className="behaviour__track"><span style={{ width: `${Math.max(3, (value(r) / peak) * 100)}%` }} /></span>
          <span className="behaviour__num">{unit(value(r))} · {r.people} {r.people === 1 ? 'person' : 'people'}</span>
        </li>
      ))}
    </ul>
  );
}

/** Owner only. How the whole group uses the app: totals and "how many people did this". No names, ever. */
export function BehaviourAdminPage() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<Report | null | 'error'>(null);

  useEffect(() => {
    let alive = true;
    setReport(null);
    void (async () => {
      if (!supabase) { setReport('error'); return; }
      const { data, error } = await supabase.rpc('owner_behaviour_report', { p_from: iso(new Date(Date.now() - days * 86400000)), p_to: iso(new Date()) });
      if (alive) setReport(error ? 'error' : (data as Report));
    })();
    return () => { alive = false; };
  }, [days]);

  function download(r: Report) {
    downloadCsv(`snacktic-behaviour-${r.from}-to-${r.to}.csv`, [
      ['Group', 'Name', 'People', 'Amount'],
      ['Summary', 'Active people', r.activePeople, r.activePeople],
      ['Summary', 'Students', r.students, r.students],
      ['Summary', 'Vendors', r.vendors, r.vendors],
      ['Summary', 'Came back on 5+ days', r.returning5, r.returning5],
      ['Summary', 'Much heavier users than average', r.outliers, r.outliers],
      ['Summary', 'People who tapped a notification', r.notifPeople, r.notifTaps],
      ...r.sections.map((x): (string | number)[] => ['Section (seconds)', nice(x.name), x.people, x.seconds ?? 0]),
      ...r.opened.map((x): (string | number)[] => ['Opened', nice(x.name), x.people, x.total ?? 0]),
      ...r.games.map((x): (string | number)[] => ['Game plays', nice(x.name), x.people, x.plays ?? 0]),
      ...r.interests.map((x): (string | number)[] => ['Interest', nice(x.name), x.people, x.total ?? 0]),
      ...r.daily.map((x): (string | number)[] => ['Active per day', x.day, x.people, x.people]),
    ]);
  }

  return (
    <section aria-labelledby="behaviour-heading" className="behaviour">
      <div>
        <h1 id="behaviour-heading">How people use Snacktic</h1>
        <p className="text-secondary">Group totals from the daily summaries phones send. You see how many people did something, never who.</p>
      </div>
      <div className="behaviour__ranges" role="group" aria-label="Time range">
        {RANGES.map((x) => (
          <Button key={x.days} variant={x.days === days ? 'primary' : 'secondary'} onClick={() => setDays(x.days)}>{x.label}</Button>
        ))}
      </div>
      {report === null && <Loading label="Reading the report" />}
      {report === 'error' && <EmptyState title="Could not load the report">Run supabase/072_behaviour_profiles.sql in the Supabase SQL editor, then try again.</EmptyState>}
      {report && report !== 'error' && (report.activePeople === 0 ? (
        <EmptyState title="No summaries yet">Phones send one summary a day, after the day is over. Check again tomorrow.</EmptyState>
      ) : (
        <>
          <div className="behaviour__facts">
            <Card><strong>{report.activePeople}</strong><span>active people</span></Card>
            <Card><strong>{report.returning5}</strong><span>came back on 5+ days</span></Card>
            <Card><strong>{report.notifPeople}</strong><span>tapped a notification</span></Card>
            <Card><strong>{report.outliers}</strong><span>much heavier than average</span></Card>
            {report.vendors > 0 && <Card><strong>{report.vendors}</strong><span>vendors</span></Card>}
          </div>
          <Card><h2>Busiest sections</h2><Bars rows={report.sections} value={(r) => r.seconds ?? 0} unit={mins} /></Card>
          <Card><h2>Things opened</h2><Bars rows={report.opened} value={(r) => r.total ?? 0} unit={(n) => `${n}×`} /></Card>
          <Card><h2>Games played</h2><Bars rows={report.games} value={(r) => r.plays ?? 0} unit={(n) => `${n}×`} /></Card>
          <Card><h2>Interests</h2><Bars rows={report.interests} value={(r) => r.total ?? 0} unit={(n) => `${n}×`} /></Card>
          <Card>
            <h2>Active people each day</h2>
            <Bars rows={report.daily.map((d) => ({ name: d.day, people: d.people }))} value={(r) => r.people} unit={(n) => `${n}`} />
          </Card>
          <Button variant="secondary" onClick={() => download(report)}>Download as a spreadsheet</Button>
        </>
      ))}
    </section>
  );
}
