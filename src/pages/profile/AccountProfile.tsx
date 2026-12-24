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
import { ProfileHeader } from './ProfileHeader';
import { EditProfile } from './EditProfile';
import { useMyLook } from './profileLook';
import { SendPoints } from './SendPoints';
import { SoundToggle } from './SoundToggle';
import { ThemePicker } from './ThemeChoice';
import { TapAmount } from './TapAmount';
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

/** A place held for something that is planned but not built. Honest label, no pretending. */
function Soon({ tone, d, title, sub }: { tone: 'a' | 'b' | 'c' | 'd'; d: string; title: string; sub: string }) {
  return (
    <li>
      <div className="pf-row pf-row--soon">
        <Ico tone={tone} d={d} />
        <span className="pf-row__t"><strong>{title}</strong><small>{sub}</small></span>
        <span className="pf-soon">Soon</span>
      </div>
    </li>
  );
}

function Empty({ d, title, sub }: { d: string; title: string; sub: string }) {
  return (
    <div className="pf-empty">
      <span className="pf-empty__ico" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></span>
      <strong>{title}</strong>
      <p>{sub}</p>
      <span className="pf-soon">Soon</span>
    </div>
  );
}

/** What a signed-in student sees: the pass, today's reward, quick places, badges, friends, then settings grouped by what they are for. */
export function AccountProfile() {
  const auth = useAuth();
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [panel, setPanel] = useState<'send' | 'edit' | null>(null);
  const [tab, setTab] = useState<'overview' | 'posts' | 'games' | 'badges' | 'settings'>('overview');
  const [sub, setSub] = useState<'posts' | 'reposts' | 'saved'>('posts');
  const profile = auth.profile;
  const look = useMyLook(profile?.id);

  if (!profile) return null;

  async function toggleNews(checked: boolean) {
    setSaving(true);
    setMessage(null);
    const result = await auth.setMarketingOptIn(checked);
    setSaving(false);
    if (!result.ok) setMessage(result.message);
  }

  const tabs: [typeof tab, string][] = [['overview', 'About'], ['posts', 'Posts'], ['games', 'Games'], ['badges', 'Badges'], ['settings', 'Settings']];

  return (
    <div className="pf">
      <ProfileHeader look={look} onEdit={() => setPanel(panel === 'edit' ? null : 'edit')} onSend={() => setPanel(panel === 'send' ? null : 'send')} sendOpen={panel === 'send'} />

      {profile.suspended && (
        <p className="form-error" role="alert">
          Your account is suspended. You can't earn, send or spend points right now. Please contact the Snacktic team.
        </p>
      )}

      {panel && (
        <section className="pf-sheet" aria-label={panel === 'send' ? 'Send points' : 'Edit profile'}>
          <div className="pf-sheet__head">
            <h2>{panel === 'send' ? 'Send points to a friend' : 'Edit profile'}</h2>
            <button type="button" className="pf-x" onClick={() => setPanel(null)} aria-label="Close">×</button>
          </div>
          {panel === 'send' ? <SendPoints /> : <EditProfile look={look} onDone={() => setPanel(null)} />}
        </section>
      )}

      <div className="pf-tabs" role="tablist" aria-label="Profile sections">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" id={`pf-tab-${key}`} aria-selected={tab === key} aria-controls="pf-panel" className="pf-tab" onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      <div className="pf-panel" id="pf-panel" role="tabpanel" aria-labelledby={`pf-tab-${tab}`} key={tab}>
        {tab === 'overview' && (
          <>
            <DailyReward variant="full" />
            <div className="pf-list" role="group" aria-label="Friends">
              <InviteCard />
              <AnonProfileRow />
            </div>
            <ul className="pf-list" aria-label="Your activity">
              <Fold icon={<Ico tone="a" d="M3 12h4l3-8 4 16 3-8h4" />} title="My activity" sub="Points, orders, games, rewards">
                <MyActivity bare />
              </Fold>
            </ul>
            <ul className="pf-list" aria-label="Quick links">
              <li><Link to="/saved" className="pf-row pf-row--link"><Ico tone="b" d="M12 21s-7-4.500-9.500-9A5.500 5.500 0 0 1 12 6a5.500 5.500 0 0 1 9.500 6C19 16.500 12 21 12 21Z" /><span className="pf-row__t"><strong>Saved events</strong><small>With reminders</small></span></Link></li>
              <Soon tone="c" d="M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h3v3h-3ZM20 14v6h-3" title="Connections" sub="Scan a friend's QR code to link up" />
              <Soon tone="a" d="M12 3l2.600 5.600 6.100.700-4.500 4.200 1.200 6L12 16.500 6.600 19.500l1.200-6L3.300 9.300l6.100-.700Z" title="Customise your profile" sub="Themes, frames and effects from Rewards" />
              <li><Link to="/rewards" className="pf-row pf-row--link"><Ico tone="d" d="M20 12v9H4v-9M2 7h20v5H2ZM12 21V7M12 7H7.500a2.500 2.500 0 1 1 0-5C11 2 12 7 12 7ZM12 7h4.500a2.500 2.500 0 1 0 0-5C13 2 12 7 12 7Z" /><span className="pf-row__t"><strong>Rewards</strong><small>Spend your points</small></span></Link></li>
            </ul>
          </>
        )}
        {tab === 'posts' && (
          <>
            <div className="pf-seg" role="group" aria-label="Posts">
              {([['posts', 'Posts'], ['reposts', 'Reposts'], ['saved', 'Saved']] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={sub === k} onClick={() => setSub(k)}>{l}</button>
              ))}
            </div>
            {sub === 'posts' && <Empty d="M4 5h16v11H8l-4 4Z" title="Your posts will live here" sub="Billboards is becoming a feed where you can post, and everything you post shows up on your profile." />}
            {sub === 'reposts' && <Empty d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" title="Your reposts will live here" sub="Repost posts, events and games. Anyone who opens your profile can see them." />}
            {sub === 'saved' && <Empty d="M6 3h12v18l-6-4-6 4Z" title="Only you can see Saved" sub="Save posts to read later. Nobody else can see what you save." />}
          </>
        )}
        {tab === 'games' && (
          <ul className="pf-list" aria-label="Games">
            <Soon tone="d" d="M6 12h4M8 10v4M15 13h.01M18 11h.01M17.500 6h-11A4.500 4.500 0 0 0 2 10.500v1A4.500 4.500 0 0 0 6.500 16c1.500 0 2-.7 3-2h5c1 1.300 1.500 2 3 2a4.500 4.500 0 0 0 4.500-4.500v-1A4.500 4.500 0 0 0 17.500 6Z" title="Recently played" sub="The games you played last" />
            <Soon tone="a" d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" title="Personal bests" sub="Your top score in each game" />
            <Soon tone="b" d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" title="Share a high score" sub="Challenge friends and start a local leaderboard" />
          </ul>
        )}
        {tab === 'badges' && <SpecialBadges />}
        {tab === 'settings' && (
          <>
            <ul className="pf-list" aria-label="Settings">
              <Soon tone="b" d="M3 10l9-6 9 6v2H3ZM5 12v7M9 12v7M15 12v7M19 12v7M3 20h18" title="Your campus" sub="See more from your school first" />
              <Soon tone="c" d="M4 6h16M7 12h10M10 18h4" title="Your feed" sub="Choose what Home shows you" />
              <Soon tone="d" d="M12 5c-5 0-9 4.500-10 7 1 2.500 5 7 10 7s9-4.500 10-7c-1-2.500-5-7-10-7ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" title="Interests on your profile" sub="Pick what people can see" />
              <Fold icon={<Ico tone="a" d="M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />} title="Your details" sub="Nickname and WhatsApp number">
                <DetailsForm />
              </Fold>
              <Fold icon={<Ico tone="d" d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v10M9.500 9.500h4a1.800 1.800 0 0 1 0 3.600h-3a1.800 1.800 0 0 0 0 3.600H15" />} title="Points per tap" sub="How much you give when you appreciate a post">
                <TapAmount />
              </Fold>
              <Fold icon={<Ico tone="b" d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.300 21a1.900 1.900 0 0 0 3.400 0" />} title="Notifications" sub="Phone alerts and email news">
                <CheckboxField checked={profile.marketingOptIn} disabled={saving} onChange={(e) => void toggleNews(e.target.checked)}>
                  Send me news and offers by email
                </CheckboxField>
                {message && <p className="form-error" role="alert">{message}</p>}
                <PushSettings />
              </Fold>
              <Fold icon={<Ico tone="c" d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />} title="Look and sound" sub="Light or dark, the look, sound effects">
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
              <Button variant="secondary" onClick={() => void auth.signOut()}>Sign out</Button>
              <p className="text-xs text-secondary">{appVersionLabel()}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
