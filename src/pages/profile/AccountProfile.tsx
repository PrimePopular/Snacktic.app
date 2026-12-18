import { useState } from 'react';
import { Link } from '../../core/router';
import { isAdminRole, roleLabel, useAuth } from '../../features/authentication';
import { SpecialBadges } from '../../features/badges';
import { Button, Card, CheckboxField, PageHeader } from '../../shared/components';
import { InstallCard } from '../../pwa/install';
import { DetailsForm } from './DetailsForm';
import { PushSettings } from '../../features/push';
import { appVersionLabel } from '../../shared/version';
import { InviteCard } from '../../features/invites';
import { MyActivity } from './MyActivity';
import { SendPoints } from './SendPoints';
import { SoundToggle } from './SoundToggle';
import { ThemePicker } from './ThemeChoice';
import { BadgesRow } from '../../features/gallery';
import { AnonProfileRow } from '../../features/anonymous/AnonHome';

/** What a signed-in student sees. Points, gifts and history are added in the Rewards slice. */
export function AccountProfile() {
  const auth = useAuth();
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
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
    <>
      <PageHeader title="Profile" />

      <Card tone="dark" className="account-hero">
        <span className="avatar" aria-hidden="true">
          {profile.username.charAt(0).toUpperCase()}
        </span>
        <div className="account-hero__text">
          <h2>{profile.username}</h2>
          {auth.email && <p className="account-hero__email">{auth.email}</p>}
          {isAdminRole(profile.role) && <span className="badge">{roleLabel(profile.role)}</span>}
        </div>
      </Card>

      {profile.suspended && (
        <p className="form-error" role="alert">
          Your account is suspended. You can't earn, send or spend points right now. Please contact the Snacktic team.
        </p>
      )}

      <BadgesRow />
      <AnonProfileRow />
      <Link to="/saved" className="anon-row anon-row--plain">
        <span className="anon-row__title">Saved events</span>
        <span className="anon-row__sub">Events you hearted, with reminders before they start.</span>
      </Link>

      <Card className="account-section">
        <details className="settings-fold">
          <summary>Send points to a friend</summary>
          <div className="settings-fold__body">
            <SendPoints />
          </div>
        </details>
      </Card>
      <InviteCard />
      <MyActivity />
      <DetailsForm />

      <InstallCard />

      <Card className="account-section">
        <details className="settings-fold">
          <summary>Settings and account</summary>
          <div className="settings-fold__body">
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

      <SpecialBadges />

      <div className="account-actions">
        {isAdminRole(profile.role) && <Button to="/admin">Open admin dashboard</Button>}
        <Button variant="secondary" onClick={() => void auth.signOut()}>
          Sign out
        </Button>
      </div>
    </>
  );
}
