import { useCallback, useEffect, useState } from 'react';
import { ownerAddGiftCodes, ownerClearGiftCodes, ownerGiftCodeCounts } from '../../features/points';
import { Button, TextAreaField } from '../../shared/components';
import { toast } from '../../shared/toast';

/** Owner only: the pool of codes for one gift card reward. Each buyer gets one. */
export function GiftCodes({ rewardId }: { rewardId: string | null }) {
  const [counts, setCounts] = useState<{ left: number; sold: number } | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { if (rewardId) ownerGiftCodeCounts(rewardId).then(setCounts, () => setCounts(null)); }, [rewardId]);
  useEffect(() => { load(); }, [load]);
  if (!rewardId) return <p className="text-secondary">Save this reward first. Then you can add the gift card codes here.</p>;
  async function add() {
    setBusy(true);
    try { const r = await ownerAddGiftCodes(rewardId as string, text); toast(`${r.added} new codes added. ${r.left} left to give out.`, 'ok'); setText(''); load(); } catch (e) { toast(e instanceof Error ? e.message : 'Could not add the codes.', 'bad'); }
    setBusy(false);
  }
  async function clear() {
    if (!window.confirm('Delete every code nobody has received yet? Codes already given out stay.')) return;
    try { const n = await ownerClearGiftCodes(rewardId as string); toast(`${n} unused codes deleted`, 'ok'); load(); } catch (e) { toast(e instanceof Error ? e.message : 'Could not delete.', 'bad'); }
  }
  return (
    <fieldset className="form-group">
      <legend>Gift card codes</legend>
      <p className="field__hint">{counts ? `${counts.left} codes left to give out, ${counts.sold} given out.` : 'Loading…'} Each student who buys gets one code. The stock follows the codes.</p>
      <TextAreaField label="Paste new codes, one on each line" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="fb-actions">
        <Button type="button" disabled={busy || !text.trim()} onClick={() => void add()}>Add codes</Button>
        <Button type="button" variant="secondary" onClick={() => void clear()}>Delete unused codes</Button>
      </div>
    </fieldset>
  );
}
