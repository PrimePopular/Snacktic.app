import { useState } from 'react';
import { Link } from '../../core/router';
import { isAdminRole, useAuth } from '../../features/authentication';
import { SpecialBadges } from '../../features/badges';
import { Button, Card, CheckboxField } from '../../shared/components';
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

/** What a signed-in student sees. Points, gifts and history are added in the Rewards slice. */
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

  const doorOpen = panel !== null;
  return (
    <div className="pf">
      <ProfilePass onSend={() => setPanel(panel === 'send' ? null : 'send')} sendOpen={panel === 'send'} />

      {profile.suspended && (
        <p className="form-error" role="alert">
          Your account is suspended. You can't earn, send or spend points right now. Please contact the Snacktic team.
        </p>
      )}

      {doorOpen && (
        <section className="pf-sheet" aria-label={panel === 'send' ? 'Send points' : 'My activity'}>
          <div className="pf-sheet__head">
            <h2>{panel === 'send' ? 'Send points to a friend' : 'My activity'}</h2>
            <button type="button" className="pf-x" onClick={() => setPanel(null)} aria-label="Close">×</button>
          </div>
          {panel === 'send' ? <SendPoints /> : <MyActivity bare />}
        </section>
      )}

      <div className="pf-tiles">
        <button type="button" className="pf-tile pf-tile--a" aria-expanded={panel === 'activity'} onClick={() => setPanel(panel === 'activity' ? null : 'activity')}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>
          <strong>My activity</strong>
          <span>Points, orders, games</span>
        </button>
        <Link to="/saved" className="pf-tile pf-tile--b">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6C19 16.500 12 21 12 21Z" /></svg>
          <strong>Saved events</strong>
          <span>With reminders</span>
        </Link>
      </div>

      <SpecialBadges />
      <AnonProfileRow />
      <InviteCard />

      <InstallCard />

      <Card className="account-section">
        <details className="settings-fold">
          <summary>Settings and account</summary>
          <div className="settings-fold__body">
            <DetailsForm />
            <CheckboxField
              checked={profile.marketingOptIn}
              disabled={saving}
              onChange={(e) => toggleNews(e.target.checked)}
            >
              Send me news and offers by email
            </CheckboxField>
            {message && (
              <p className="form-error" role="alert">
                {message}
              </p>
            )}
            <ThemePicker />
            <SoundToggle />
            <PushSettings />
            <div className="account-links">
              {!isAdminRole(profile.role) && (
                <Button variant="secondary" to="/my-events">
                  Add your own event
                </Button>
              )}
              <Button variant="secondary" to="/reset-password">
                Change password
              </Button>
              <Button variant="secondary" to="/support">
                Support & Feedback
              </Button>
              <Link to="/about" className="text-small">
                About Snacktic and community
              </Link>
              <Link to="/privacy" className="text-small">
                Privacy notice
              </Link>
              <Link to="/terms" className="text-small">
                Terms of Service
              </Link>
              <Link to="/fair-play" className="text-small">
                Fair play notice
              </Link>
              <p className="text-xs text-secondary">{appVersionLabel()}</p>
            </div>
          </div>
        </details>
      </Card>

      <div className="account-actions">
        {isAdminRole(profile.role) && <Button to="/admin">Open admin dashboard</Button>}
        <Button variant="secondary" onClick={() => void auth.signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
}
