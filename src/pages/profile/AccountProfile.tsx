import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from '../../core/router';
import { isAdminRole, useAuth } from '../../features/authentication';
import { SpecialBadges } from '../../features/badges';
import { DailyReward } from '../../features/daily';
import { openOnboarding } from '../../features/onboarding';
import { Button, CheckboxField } from '../../shared/components';
import { InstallCard } from '../../pwa/install';
import { DetailsForm } from './DetailsForm';
import { PushSettings } from '../../features/push';
import { appVersionLabel } from '../../shared/version';
import { InviteCard } from '../../features/invites';
import { MyActivity } from './MyActivity';
import { ProfilePass } from './ProfilePass';
import { SendPoints } from './SendPoints';
import { SoundToggle } from './SoundToggle';
import { ThemePicker } from './ThemeChoice';
import { AnonProfileRow } from '../../features/anonymous/AnonHome';

/** One small line icon in a coloured chip. Every row on this page uses the same chip, so the page reads as one system. */
function Ico({ d, tone }: { d: string; tone: 'a' | 'b' | 'c' | 'd' }) {
  return (
    <span className={`pf-ico pf-ico--${tone}`} aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
    </span>
  );
}

/** A row that opens in place. Its content only exists while it is open. */
function Fold({ icon, title, sub, children }: { icon: ReactNode; title: string; sub: string; children: ReactNode }) {
  return (
    <li>
      <details className="pf-fold">
        <summary>
          {icon}
          <span className="pf-row__t"><strong>{title}</strong><small>{sub}</small></span>
        </summary>
        <div className="pf-fold__body">{children}</div>
      </details>
    </li>
  );
}

/** What a signed-in student sees: the pass, today's reward, quick places, badges, friends, then settings grouped by what they are for. */
export function AccountProfile() {
  const auth = useAuth();
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [panel, setPanel] = useState<'send' | 'activity' | null>(null);
  const profile = auth.profile;

  if (!profile) return null;

  async function toggleNews(checked: boolean) {
    setSaving(true);
    setMessage(null);
    const result = await auth.setMarketingOptIn(checked);
    setSaving(false);
    if (!result.ok) setMessage(result.message);
  }

  return (
    <div className="pf">
      <ProfilePass onSend={() => setPanel(panel === 'send' ? null : 'send')} sendOpen={panel === 'send'} />

      {profile.suspended && (
        <p className="form-error" role="alert">
          Your account is suspended. You can't earn, send or spend points right now. Please contact the Snacktic team.
        </p>
      )}

      {panel && (
        <section className="pf-sheet" aria-label={panel === 'send' ? 'Send points' : 'My activity'}>
          <div className="pf-sheet__head">
            <h2>{panel === 'send' ? 'Send points to a friend' : 'My activity'}</h2>
            <button type="button" className="pf-x" onClick={() => setPanel(null)} aria-label="Close">×</button>
          </div>
          {panel === 'send' ? <SendPoints /> : <MyActivity bare />}
        </section>
      )}

      <DailyReward variant="full" />

      <div className="pf-tiles">
        <button type="button" className="pf-tile pf-tile--a" aria-expanded={panel === 'activity'} onClick={() => setPanel(panel === 'activity' ? null : 'activity')}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>
          <strong>My activity</strong>
          <span>Points, orders, games</span>
        </button>
        <Link to="/saved" className="pf-tile pf-tile--b">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-4.500-9.500-9A5.500 5.500 0 0 1 12 6a5.500 5.500 0 0 1 9.500 6C19 16.500 12 21 12 21Z" /></svg>
          <strong>Saved events</strong>
          <span>With reminders</span>
        </Link>
      </div>

      <SpecialBadges />

      <div className="pf-list" role="group" aria-label="Friends">
        <InviteCard />
        <AnonProfileRow />
      </div>

      <ul className="pf-list" aria-label="Settings">
        <Fold icon={<Ico tone="a" d="M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />} title="Your details" sub="Nickname and WhatsApp number">
          <DetailsForm />
        </Fold>
        <Fold icon={<Ico tone="b" d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.300 21a1.900 1.900 0 0 0 3.400 0" />} title="Notifications" sub="Phone alerts and email news">
          <CheckboxField checked={profile.marketingOptIn} disabled={saving} onChange={(e) => void toggleNews(e.target.checked)}>
            Send me news and offers by email
          </CheckboxField>
          {message && <p className="form-error" role="alert">{message}</p>}
          <PushSettings />
        </Fold>
        <Fold icon={<Ico tone="c" d="M12 3a9 9 0 1 0 9 9c0-.5-.5-1-1-1a5 5 0 0 1-5-5c0-.5-.5-1-1-1h-2Z" />} title="Look and sound" sub="Light or dark, the look, sound effects">
          <ThemePicker />
          <SoundToggle />
        </Fold>
        <Fold icon={<Ico tone="d" d="M12 3v12m0 0-4-4m4 4 4-4M4 19h16" />} title="Get the app" sub="Add Snacktic to your home screen">
          <InstallCard />
        </Fold>
        <Fold icon={<Ico tone="a" d="M9 9a3 3 0 1 1 4 2.800c-.7.300-1 1-1 1.700M12 17h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z" />} title="Help and about" sub="Support, password, rules">
          <ul className="pf-links">
            <li><Link to="/support">Support and feedback</Link></li>
            {!isAdminRole(profile.role) && <li><Link to="/my-events">Add your own event</Link></li>}
            <li><Link to="/reset-password">Change password</Link></li>
            <li><button type="button" className="link-button" onClick={openOnboarding}>Take the Snacktic tour</button></li>
            <li><Link to="/about">About Snacktic and community</Link></li>
            <li><Link to="/privacy">Privacy notice</Link></li>
            <li><Link to="/terms">Terms of Service</Link></li>
            <li><Link to="/fair-play">Fair play notice</Link></li>
          </ul>
        </Fold>
      </ul>

      <div className="pf-end">
        {isAdminRole(profile.role) && <Button to="/admin">Open admin dashboard</Button>}
        <Button variant="secondary" onClick={() => void auth.signOut()}>
          Sign out
        </Button>
        <p className="text-xs text-secondary">{appVersionLabel()}</p>
      </div>
    </div>
  );
}
