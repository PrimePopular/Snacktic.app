import { useEffect, useState } from 'react';
import { listCategories } from '../../features/events';
import type { EventCategory } from '../../features/events';
import { myInterestState, readHomeMix, readPicked, recordInterest, setMyInterests, TOPIC_CHOICES, writeHomeMix, writePicked } from '../../features/recommendations';

/** Two small controls: what is mixed in between posts, and which kinds of events and places you like. Each tap says it was saved. */
export function YourFeed() {
  const [mix, setMix] = useState(readHomeMix);
  const [picked, setPicked] = useState<number[]>(readPicked);
  const [event, setEvent] = useState<EventCategory[]>([]);
  const [place, setPlace] = useState<EventCategory[]>([]);
  const [note, setNote] = useState('');
  const [topics, setTopics] = useState<string[]>([]);
  useEffect(() => { void myInterestState().then((s) => s && setTopics(s.picks)); }, []);
  useEffect(() => {
    let on = true;
    void listCategories('event').then((c) => on && setEvent(c.filter((x) => x.active)), () => undefined);
    void listCategories('place').then((c) => on && setPlace(c.filter((x) => x.active)), () => undefined);
    return () => { on = false; };
  }, []);
  const saved = (text = 'Saved. You will see the change on Home and in the Feed.') => { setNote(text); window.setTimeout(() => setNote(''), 2800); };
  const toggle = (k: keyof typeof mix, label: string) => { const next = { ...mix, [k]: !mix[k] }; setMix(next); writeHomeMix(next); saved(`${label} ${next[k] ? 'on' : 'off'}. Saved.`); };
  const pick = (c: EventCategory) => {
    const on = picked.includes(c.id);
    const next = on ? picked.filter((i) => i !== c.id) : [...picked, c.id];
    setPicked(next); writePicked(next);
    recordInterest(c.id, on ? -6 : 6);
    saved(on ? `${c.name} removed. Saved.` : `${c.name} added. You will see more of it.`);
  };
  const topic = (id: string, label: string) => {
    const next = topics.includes(id) ? topics.filter((x) => x !== id) : [...topics, id];
    setTopics(next);
    void setMyInterests(next).then(() => saved(`${label} ${next.includes(id) ? 'added. You will see more of it.' : 'removed. Saved.'}`), () => saved('Could not save that.'));
  };
  return (
    <div className="pf-yf">
      <h4>What I am into</h4>
      <div className="pf-yf__row">{TOPIC_CHOICES.map((c) => <button key={c.id} type="button" className="pf-chip pf-chip--pick" aria-pressed={topics.includes(c.id)} onClick={() => topic(c.id, c.label)}>{c.emoji} {c.label}</button>)}</div>
      <h4>Between posts, show me</h4>
      <div className="pf-yf__row">
        {([['events', 'Events'], ['places', 'Places to visit'], ['games', 'Games']] as const).map(([k, l]) => (
          <button key={k} type="button" className="pf-chip pf-chip--pick" aria-pressed={mix[k]} onClick={() => toggle(k, l)}>{l}</button>
        ))}
      </div>
      {event.length > 0 && <><h4>Events I like</h4><div className="pf-yf__row">{event.map((c) => <button key={c.id} type="button" className="pf-chip pf-chip--pick" aria-pressed={picked.includes(c.id)} onClick={() => pick(c)}>{c.name}</button>)}</div></>}
      {place.length > 0 && <><h4>Places I like</h4><div className="pf-yf__row">{place.map((c) => <button key={c.id} type="button" className="pf-chip pf-chip--pick" aria-pressed={picked.includes(c.id)} onClick={() => pick(c)}>{c.name}</button>)}</div></>}
      <p role="status" className="text-secondary pf-yf__note">{note || 'Ads and announcements always show.'}</p>
    </div>
  );
}
