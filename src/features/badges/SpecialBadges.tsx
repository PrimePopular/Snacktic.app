import { useCallback, useEffect, useId, useState } from 'react';
import { useAuth } from '../authentication';
import { Link } from '../../core/router';
import { listMyBadges, Medal } from '../gallery';
import type { Badge } from '../gallery';
import { Button, Modal, TextField } from '../../shared/components';
import { toast } from '../../shared/toast';
import { shareBadge } from './badgeShareCard';
import { DetectiveList } from './DetectiveList';
import { EARNED_INFO, giveBadge, myBadgeHides, myEarnedBadges, setBadgeHidden } from './earnedService';
import type { EarnedBadge, EarnedSlug, PublicBadge } from './earnedService';
import {
  announceBadgesChanged, BADGES_CHANGED, cancelBadgeTransfer, claimSpecialBadge, getMySpecialBadges, respondBadgeTransfer, transferSpecialBadge,
} from './badgeService';
import type { MySpecialBadges, SpecialBadge } from './badgeService';
import '../gallery/medal.css';
import './badges.css';

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Profile: every badge a person has, gallery and special, on one shelf. Tap one to see what it does; passing it on is tucked inside. */
export function SpecialBadges() {
  const { profile } = useAuth();
  const [data, setData] = useState<MySpecialBadges | null>(null);
  const [gallery, setGallery] = useState<Badge[] | null>(null);
  const [galleryOpen, setGalleryOpen] = useState<Badge | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [passing, setPassing] = useState(false);
  const [giveTo, setGiveTo] = useState<string | null>(null);
  const [giving, setGiving] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [earned, setEarned] = useState<EarnedBadge[]>([]);
  const [earnedOpen, setEarnedOpen] = useState<EarnedSlug | null>(null);
  const [hides, setHides] = useState<string[]>([]);
  const earnedId = useId();
  const isHidden = (kind: PublicBadge['kind'], ref: string) => hides.includes(`${kind}:${ref}`);
  async function toggleHide(kind: PublicBadge['kind'], ref: string) {
    const now = !isHidden(kind, ref);
    const key = `${kind}:${ref}`;
    setHides((h) => (now ? [...h, key] : h.filter((x) => x !== key)));
    try { await setBadgeHidden(kind, ref, now); } catch { setHides((h) => (now ? h.filter((x) => x !== key) : [...h, key])); }
  }
  const hideBtn = (kind: PublicBadge['kind'], ref: string) => (
    <button type="button" className="link-button" aria-pressed={isHidden(kind, ref)} onClick={() => void toggleHide(kind, ref)}>{isHidden(kind, ref) ? 'Show this badge on my profile' : 'Hide this badge from my profile'}</button>
  );
  const [username, setUsername] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const detailId = useId();
  const howId = useId();
  const galleryId = useId();

  const load = useCallback(() => { void getMySpecialBadges().then(setData); }, []);
  useEffect(() => {
    if (!profile) return;
    load();
    void listMyBadges().then(setGallery);
    void myEarnedBadges().then(setEarned);
    void myBadgeHides().then(setHides);
    window.addEventListener(BADGES_CHANGED, load);
    return () => window.removeEventListener(BADGES_CHANGED, load);
  }, [profile, load]);

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text: done });
      setPassing(false);
      setUsername('');
      load();
      announceBadgesChanged();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Something went wrong. Try again.' });
    }
    setBusy(false);
  }

  if (!profile || !data) return null;
  const held = data.badges.filter((b) => b.status === 'active');
  const offered = data.badges.filter((b) => b.status === 'offered');
  const galleryBadges = gallery ?? [];
  const shown: SpecialBadge | undefined = data.badges.find((b) => b.id === open && b.status === 'active');
  const lockedUntil = shown?.lockedUntil && Date.parse(shown.lockedUntil) > Date.now() ? dateFormat.format(new Date(shown.lockedUntil)) : null;

  function close() { setOpen(null); setPassing(false); setUsername(''); setMessage(null); }

  return (
    <section className="badges-row special-badges" aria-label="My badges">
      <div className="badges-row__head"><strong>My badges</strong></div>

      {data.incoming.map((t) => (
        <div key={t.id} className="special-badge special-badge--incoming">
          <Medal emoji={t.emoji} color={t.color} seed={t.slug} size={44} label={t.badge} />
          <div className="special-badge__body">
            <strong>{t.from} wants to pass you the {t.badge} badge</strong>
            <p className="text-secondary text-small">It is yours only when you accept.</p>
            <div className="special-badge__actions">
              <Button disabled={busy} onClick={() => void run(() => respondBadgeTransfer(t.id, true), 'The badge is yours now.')}>Accept</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void run(() => respondBadgeTransfer(t.id, false), 'You said no thanks.')}>No thanks</Button>
            </div>
          </div>
        </div>
      ))}

      {offered.map((b) => (
        <div key={b.id} className="special-badge special-badge--incoming">
          <Medal emoji={b.emoji} color={b.color} seed={b.slug} size={44} label={b.name} />
          <div className="special-badge__body">
            <strong>You were given the {b.name} badge</strong>
            <p className="text-secondary text-small">Claim it{b.expiresAt ? ` before ${dateFormat.format(new Date(b.expiresAt))}` : ' within 3 days'}, or it goes back.</p>
            <div className="special-badge__actions">
              <Button disabled={busy} onClick={() => void run(() => claimSpecialBadge(b.id), 'The badge is yours.')}>Claim badge</Button>
            </div>
          </div>
        </div>
      ))}

      {held.length + galleryBadges.length + earned.length > 0 ? (
        <ul className="badges-row__list">
          {earned.map((b) => (
            <li key={b.slug}>
              <button type="button" onClick={() => setEarnedOpen(b.slug)} aria-label={`${EARNED_INFO[b.slug].name} badge. View details`}>
                <Medal emoji={EARNED_INFO[b.slug].emoji} color={EARNED_INFO[b.slug].color} seed={b.slug} size={56} />
                <span>{EARNED_INFO[b.slug].name}</span>
              </button>
            </li>
          ))}
          {held.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => { setOpen(b.id); setMessage(null); }} aria-label={`${b.name} badge, number ${b.serial}. View details`}>
                <Medal emoji={b.emoji} color={b.color} seed={b.slug} size={56} />
                <span>{b.name}</span>
              </button>
            </li>
          ))}
          {galleryBadges.map((b) => (
            <li key={b.gameId}>
              <button type="button" onClick={() => setGalleryOpen(b)} aria-label={`${b.name} badge, details`}>
                <Medal emoji={b.emoji} color={b.color} size={56} seed={b.gameId} />
                <span>{b.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="badges-row__empty">Finish a game in the <Link to="/gallery">Game gallery</Link> to earn your first badge.</p>
      )}
      {message && !shown && <p className={message.ok ? 'form-notice' : 'form-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
      <button type="button" className="link-button" onClick={() => setHowOpen(true)}>Earn more badges</button>

      <Modal open={shown !== undefined} onClose={close} labelledBy={detailId} className="badge-offer">
        {shown && (
          <div className="badge-offer__inner">
            <div className="badge-offer__medal"><Medal emoji={shown.emoji} color={shown.color} seed={shown.slug} size={104} label={shown.name} /></div>
            <h2 id={detailId}>{shown.name}</h2>
            <p className="badge-offer__serial">Badge number {shown.serial}{shown.limited && shown.maxSupply ? ` of ${shown.maxSupply}` : ''}</p>
            <p className="text-secondary">{shown.description}</p>
            {shown.pendingTo ? (
              <p className="text-small">Waiting for {shown.pendingTo} to accept. <button type="button" className="link-button" onClick={() => void run(() => cancelBadgeTransfer(shown.id), 'Cancelled.')}>Cancel</button></p>
            ) : shown.transferable ? (
              passing ? (
                <form className="special-badge__form" onSubmit={(e) => { e.preventDefault(); void run(() => transferSpecialBadge(shown.id, username), 'Offer sent. It moves when they accept.'); }}>
                  <TextField label="Their username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
                  <p className="text-secondary text-small">If they accept, you lose what this badge does, and it cannot move again for a while.</p>
                  <div className="special-badge__actions">
                    <Button type="submit" disabled={busy || !username.trim()}>Send offer</Button>
                    <Button variant="secondary" onClick={() => setPassing(false)}>Back</Button>
                  </div>
                </form>
              ) : lockedUntil ? (
                <p className="text-secondary text-small">It can be passed on again after {lockedUntil}.</p>
              ) : (
                <button type="button" className="link-button" onClick={() => { setPassing(true); setMessage(null); }}>Pass this badge on</button>
              )
            ) : null}
            {shown.grantsRole ? null : <Button onClick={() => void shareBadge(shown.name, shown.emoji, shown.color)}>Share badge</Button>}
            {shown.grantsRole ? null : hideBtn('special', shown.slug)}
            {message && <p className={message.ok ? 'form-notice' : 'form-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
            <Button variant="secondary" onClick={close}>Close</Button>
          </div>
        )}
      </Modal>

      <Modal open={galleryOpen !== null} onClose={() => setGalleryOpen(null)} labelledBy={galleryId}>
        {galleryOpen && (
          <div className="badge-card">
            <Medal emoji={galleryOpen.emoji} color={galleryOpen.color} size={110} seed={galleryOpen.gameId} label={`${galleryOpen.name} badge`} />
            <h2 id={galleryId}>{galleryOpen.name}</h2>
            <p className="text-secondary">Earned by finishing {galleryOpen.gameTitle}</p>
            <p className="badge-card__no">No. {galleryOpen.serial}{galleryOpen.limit ? ` of ${galleryOpen.limit}` : ''}</p>
            {galleryOpen.limit ? <p className="text-small text-secondary">Only {galleryOpen.limit} of these will ever exist.</p> : <p className="text-small text-secondary">{galleryOpen.issued} given out so far.</p>}
            <p className="text-small text-secondary">Badge code</p>
            <p className="badge-card__code">{galleryOpen.code}</p>
            <p className="text-small text-secondary">{new Date(galleryOpen.earnedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <Button onClick={() => void shareBadge(galleryOpen.name, galleryOpen.emoji, galleryOpen.color)}>Share badge</Button>
            {hideBtn('gallery', galleryOpen.gameId)}
            <Button variant="secondary" onClick={() => setGalleryOpen(null)}>Close</Button>
          </div>
        )}
      </Modal>

      <Modal open={earnedOpen !== null} onClose={() => setEarnedOpen(null)} labelledBy={earnedId}>
        {earnedOpen && (
          <div className="badge-card">
            <Medal emoji={EARNED_INFO[earnedOpen].emoji} color={EARNED_INFO[earnedOpen].color} size={110} seed={earnedOpen} label={`${EARNED_INFO[earnedOpen].name} badge`} />
            <h2 id={earnedId}>{EARNED_INFO[earnedOpen].name}</h2>
            <p className="text-secondary">{EARNED_INFO[earnedOpen].about}</p>
            <p className="text-small text-secondary">Earned {new Date(earned.find((b) => b.slug === earnedOpen)?.earnedAt ?? Date.now()).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <Button onClick={() => void shareBadge(EARNED_INFO[earnedOpen].name, EARNED_INFO[earnedOpen].emoji, EARNED_INFO[earnedOpen].color)}>Share badge</Button>
            {hideBtn('earned', earnedOpen)}
            {earnedOpen !== 'event-creator' && (giveTo === null ? (
              <Button variant="secondary" onClick={() => setGiveTo('')}>Give this badge to a friend</Button>
            ) : (
              <form className="badge-give" onSubmit={(e) => {
                e.preventDefault();
                const slug = earnedOpen;
                setGiving(true);
                giveBadge(giveTo, slug).then((name) => { toast(`${EARNED_INFO[slug].name} is now ${name}'s`, 'ok'); setGiveTo(null); setEarnedOpen(null); return myEarnedBadges().then(setEarned); })
                  .catch((err) => toast(err instanceof Error ? err.message : 'Could not give it.', 'bad')).finally(() => setGiving(false));
              }}>
                <TextField label="Friend's username" value={giveTo} onChange={(e) => setGiveTo(e.target.value)} autoComplete="off" />
                <p className="text-small text-secondary">It leaves your profile and goes to theirs. You cannot get it back unless they give it to you.</p>
                <Button type="submit" disabled={giving || giveTo.trim().length < 2}>{giving ? 'Giving…' : 'Give it away'}</Button>
                <Button variant="secondary" type="button" onClick={() => setGiveTo(null)}>Cancel</Button>
              </form>
            ))}
            <Button variant="secondary" onClick={() => { setGiveTo(null); setEarnedOpen(null); }}>Close</Button>
          </div>
        )}
      </Modal>

      <Modal open={howOpen} onClose={() => setHowOpen(false)} labelledBy={howId} className="badge-offer">
        <div className="badge-offer__inner">
          <h2 id={howId}>Earn more badges</h2>
          <p className="text-secondary">Badges come from the Game gallery, and from other places around Snacktic too: finishing certain tasks, trying new things, or simply being active. Keep exploring and see what turns up.</p>
          <Button to="/gallery">Open the Game gallery</Button>
          <Button variant="secondary" onClick={() => setHowOpen(false)}>Close</Button>
        </div>
      </Modal>
      <DetectiveList held={earned.some((b) => b.slug === 'detective')} />
    </section>
  );
}
