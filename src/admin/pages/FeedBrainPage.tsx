import { useCallback, useEffect, useState } from 'react';
import { ownerAddTopicWords, ownerFeedBrain, ownerFeedWeights, ownerRemoveTopicWord, ownerResetFeedWeights, ownerRetagPosts, ownerSetFeedWeight, ownerTopicWords } from '../../features/spread';
import type { FeedBrainReport, FeedWeight } from '../../features/spread';
import { Button, Card, Loading, SelectField, TextAreaField, TextField } from '../../shared/components';
import { toast } from '../../shared/toast';

const err = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

function Dial({ w, onSaved }: { w: FeedWeight; onSaved: () => void }) {
  const [v, setV] = useState(String(w.value));
  const changed = Number(v) !== w.value;
  async function save() {
    try { await ownerSetFeedWeight(w.key, Number(v)); toast('Saved', 'ok'); onSaved(); } catch (e) { toast(err(e, 'Could not save.'), 'bad'); }
  }
  return (
    <div className="fb-dial">
      <TextField label={w.note} hint={`Normal: ${w.def}`} type="number" step="0.1" min="0" max="10" value={v} onChange={(e) => setV(e.target.value)} />
      {changed && <Button onClick={() => void save()}>Save</Button>}
    </div>
  );
}

/** Owner only. How the Feed learns: what people do, supply and demand by topic, the dials, and the topic word lists. */
export function FeedBrainPage() {
  const [report, setReport] = useState<FeedBrainReport | null>(null);
  const [weights, setWeights] = useState<FeedWeight[]>([]);
  const [words, setWords] = useState<{ topic: string; words: string[] }[]>([]);
  const [topic, setTopic] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, w, t] = await Promise.all([ownerFeedBrain(), ownerFeedWeights(), ownerTopicWords()]);
      setReport(r); setWeights(w); setWords(t); setError('');
      setTopic((cur) => cur || t[0]?.topic || '');
    } catch (e) { setError(err(e, 'Could not load. Run supabase/105 first.')); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function add() {
    try { const n = await ownerAddTopicWords(topic, text); toast(`${n} words saved`, 'ok'); setText(''); await load(); } catch (e) { toast(err(e, 'Could not add.'), 'bad'); }
  }
  async function retag() {
    try { const n = await ownerRetagPosts(); toast(`${n} posts tagged again`, 'ok'); await load(); } catch (e) { toast(err(e, 'Could not tag.'), 'bad'); }
  }
  async function reset() {
    if (!window.confirm('Put every dial back to its normal value?')) return;
    try { await ownerResetFeedWeights(); toast('Dials reset', 'ok'); await load(); } catch (e) { toast(err(e, 'Could not reset.'), 'bad'); }
  }

  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!report) return <Loading label="Loading the Feed brain" />;
  const s = report.signals;
  const reads = s.read ?? 0;
  const maxPosts = Math.max(1, ...report.topics.map((t) => t.posts));
  const maxInterest = Math.max(1, ...report.topics.map((t) => t.interest));
  return (
    <div className="fb">
      <Card>
        <h2>This week</h2>
        <p className="text-secondary">What students did with posts in the last 7 days. Nobody is named.</p>
        <div className="fb-tiles">
          <div><strong>{reads}</strong><span>read a post (4 s or more)</span></div>
          <div><strong>{s.open ?? 0}</strong><span>opened a post</span></div>
          <div><strong>{s.skip ?? 0}</strong><span>scrolled past fast</span></div>
          <div><strong>{s.hide ?? 0}</strong><span>said not interested</span></div>
          <div><strong>{reads > 0 ? Math.round(((s.hide ?? 0) / reads) * 1000) : 0}</strong><span>hides per 1000 reads. Lower is better.</span></div>
        </div>
        <p className="text-secondary">{report.people.learning} of {report.people.total} students have taste the Feed has learned in the last 2 weeks. {report.people.picked} picked their interests. The rest see what is trending and posts from people they know.</p>
      </Card>

      <Card>
        <h2>Topics: posts and what students like</h2>
        <p className="text-secondary">Posts in the last 30 days against the interest students have shown. A long bar of posts with a short bar of interest means people are not engaging with that topic. {report.untagged30} of {report.posts30} posts matched no topic word; add words below to catch more.</p>
        <div className="fb-rows">
          {report.topics.map((t) => (
            <div key={t.topic} className="fb-row">
              <strong>{t.topic}</strong>
              <span className="fb-bar" aria-label={`${t.posts} posts`}><i style={{ width: `${(t.posts / maxPosts) * 100}%` }} /></span>
              <span className="fb-bar fb-bar--b" aria-label={`${t.interest} interest`}><i style={{ width: `${(t.interest / maxInterest) * 100}%` }} /></span>
              <span className="text-secondary">{t.posts} posts, {t.interest} interest</span>
            </div>
          ))}
        </div>
      </Card>

      {report.hidden.length > 0 && (
        <Card>
          <h2>Most hidden posts (30 days)</h2>
          <ul className="fb-hidden">{report.hidden.map((h) => <li key={h.id}><strong>{h.hides}</strong> {h.text || '(picture post)'}</li>)}</ul>
        </Card>
      )}

      <Card>
        <h2>Dials</h2>
        <p className="text-secondary">How much each thing counts when the Feed orders posts. Change one at a time, wait a few days, then check "This week" above.</p>
        {weights.map((w) => <Dial key={w.key + w.value} w={w} onSaved={() => void load()} />)}
        <Button variant="secondary" onClick={() => void reset()}>Put every dial back to normal</Button>
      </Card>

      <Card>
        <h2>Topic words</h2>
        <p className="text-secondary">The Feed tags each post by these words. Paste words separated by commas or new lines. A word belongs to one topic. Then tap "Tag posts again".</p>
        <SelectField label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
          {words.map((t) => <option key={t.topic} value={t.topic}>{t.topic} ({t.words.length} words)</option>)}
        </SelectField>
        <TextAreaField label="New words" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="fb-actions">
          <Button onClick={() => void add()} disabled={!text.trim()}>Add words</Button>
          <Button variant="secondary" onClick={() => void retag()}>Tag posts again</Button>
        </div>
        {words.map((t) => (
          <details key={t.topic} className="fb-words">
            <summary>{t.topic}: {t.words.length} words</summary>
            <div className="fb-chips">
              {t.words.map((w) => <button key={w} type="button" className="fb-chip" aria-label={`Remove ${w}`} onClick={() => { void ownerRemoveTopicWord(w).then(load).catch((e) => toast(err(e, 'Could not remove.'), 'bad')); }}>{w} ×</button>)}
            </div>
          </details>
        ))}
      </Card>
    </div>
  );
}
