import { useEffect, useState } from 'react';
import { EARNED_INFO, myEarnedBadges, setEarnedHidden } from './earnedService';
import type { EarnedBadge, EarnedSlug } from './earnedService';
import { toast } from '../../shared/toast';

/** Profile > Badges: the badges you earn. Earned ones can be hidden from other people. */
export function EarnedBadges() {
  const [list, setList] = useState<EarnedBadge[] | null>(null);
  useEffect(() => { let on = true; void myEarnedBadges().then((l) => on && setList(l)); return () => { on = false; }; }, []);
  async function hide(slug: EarnedSlug, hidden: boolean) {
    setList((cur) => cur?.map((b) => (b.slug === slug ? { ...b, hidden } : b)) ?? cur);
    try { await setEarnedHidden(slug, hidden); toast(hidden ? 'Hidden from your profile' : 'Shown on your profile', 'ok'); } catch (e) { setList((cur) => cur?.map((b) => (b.slug === slug ? { ...b, hidden: !hidden } : b)) ?? cur); toast(e instanceof Error ? e.message : 'Could not change that.', 'bad'); }
  }
  const slugs = Object.keys(EARNED_INFO) as EarnedSlug[];
  return (
    <section className="earned" aria-label="Badges you earn">
      <h3 className="pf-sub">Badges you earn</h3>
      <ul className="earned__list">
        {slugs.map((s) => {
          const got = list?.find((b) => b.slug === s);
          const info = EARNED_INFO[s];
          return (
            <li key={s} className={`earned__item${got ? '' : ' earned__item--locked'}`}>
              <span className="earned__emoji" aria-hidden="true">{info.emoji}</span>
              <span className="earned__text"><strong>{info.name}</strong><small>{got ? `Earned ${new Date(got.earnedAt).toLocaleDateString()}` : info.how}</small></span>
              {got && <button type="button" className="pf-share" aria-pressed={got.hidden} onClick={() => void hide(s, !got.hidden)}>{got.hidden ? 'Show' : 'Hide'}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
