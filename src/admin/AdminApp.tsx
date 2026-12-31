import { useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';
import { isAdminRole, isEditorRole, isOwnerRole, roleLabel, useAuth } from '../features/authentication';
import type { Role } from '../features/authentication';
import { Link } from '../core/router';
import { Button, EmptyState, Loading, Logo, Modal } from '../shared/components';
import { useOverscrollSpring } from '../shared/useOverscrollSpring';
import { AdminWelcome } from './AdminWelcome';
import { AdsPage } from './pages/AdsPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { BillboardsAdminPage } from './pages/BillboardsAdminPage';
import { CampusPage } from './pages/CampusPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { GalleryAdminPage } from './pages/GalleryAdminPage';
import { CommunityAdminPage } from './pages/CommunityAdminPage';
import { EventRequestsPage } from './pages/EventRequestsPage';
import { AnonymousAdminPage } from './pages/AnonymousAdminPage';
import { DailyNotificationsPage } from './pages/DailyNotificationsPage';
import { DeliveryPage } from './pages/DeliveryPage';
import { EventsPage } from './pages/EventsPage';
import { purgeEndedEvents } from '../features/events';
import { FeedbackPage } from './pages/FeedbackPage';
import { FindFriendAdminPage } from './pages/FindFriendAdminPage';
import { GameChallengesPage } from './pages/GameChallengesPage';
import { GamesAdminPage } from './pages/GamesAdminPage';
import { PlacesPage } from './pages/PlacesPage';
import { NewsAdminPage } from './pages/NewsAdminPage';
import { PointsAdminPage } from './pages/PointsAdminPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { CrossMixPage } from './pages/CrossMixPage';
import { GameArtPage } from './pages/GameArtPage';
import { TreasureAdminPage } from './pages/TreasureAdminPage';
import { FpStoreAdminPage } from './pages/FpStoreAdminPage';
import { PageXAdminPage } from './pages/PageXAdminPage';
import { BannersAdminPage } from './pages/BannersAdminPage';
import { StyleShopAdminPage } from './pages/StyleShopAdminPage';
import { FeedBrainPage } from './pages/FeedBrainPage';
import { InviteAdminPage } from './pages/InviteAdminPage';
import { RewardsAdminPage } from './pages/RewardsAdminPage';
import { ShareLinkPage } from './pages/ShareLinkPage';
import { SecurityPage } from './pages/SecurityPage';
import { StorageCleanupPage } from './pages/StorageCleanupPage';
import { ShopsPage } from './pages/ShopsPage';
import { StudentsPage } from './pages/StudentsPage';
import { TeamPage } from './pages/TeamPage';
import { BadgesAdminPage } from './pages/BadgesAdminPage';
import { BehaviourAdminPage } from './pages/BehaviourAdminPage';
import { VendorsAdminPage } from './pages/VendorsAdminPage';
import { SpreadAdminPage } from './pages/SpreadAdminPage';
import { AdminTeamViewPage } from './pages/AdminTeamViewPage';
import './admin.css';

/**
 * Administrative dashboard (separate from the student app).
 *
 * SECURITY: this code ships in the same static bundle as the student app, so hiding the route
 * protects nothing by itself. Real protection is in the database: Row Level Security on every
 * table and owner/admin checks inside the functions. The checks below only decide what to
 * display. Never trust them for security.
 */
type Tab = 'students' | 'team' | 'announcements' | 'billboards' | 'news' | 'events' | 'places' | 'shops' | 'ads' | 'findfriend' | 'share' | 'campus' | 'gamechallenges' | 'dailynotes' | 'cleanup' | 'feedback' | 'delivery' | 'categories' | 'rewards' | 'points' | 'analysis' | 'treasure' | 'crossmix' | 'gameart' | 'games' | 'security' | 'fpstore' | 'pagex' | 'invites' | 'community' | 'eventrequests' | 'anonymous' | 'gallery' | 'badges' | 'teamview' | 'behaviour' | 'vendors' | 'spread' | 'banners' | 'styleshop' | 'feedbrain';

function Shell({ role, children }: { role?: Role; children: ReactNode }) {
  return (
    <div className="admin-shell">
      <header className="admin-bar">
        <Logo size={32} showWordmark tone="light" />
        <span className="admin-bar__tag">{role ? roleLabel(role) : 'Admin'}</span>
        <Link to="/" className="admin-bar__back">
          Back to the app
        </Link>
      </header>
      <main className="admin-main">{children}</main>
    </div>
  );
}

interface Section {
  id: Tab;
  label: string;
  group: 'Content' | 'Store' | 'People' | 'Games' | 'Promote' | 'Control';
  /** Only the owner sees it. */
  ownerOnly?: boolean;
  /** One short line shown under the page name, so a new admin knows what the page is for. */
  hint: string;
}

const sections: Section[] = [
  { id: 'announcements', label: 'Announcements', group: 'Content', hint: 'Short notices every student sees at the top of Discover.' },
  { id: 'billboards', label: 'Snacktic page', group: 'Content', hint: 'Posts for the Snacktic page: pictures, video, links, quotes. Bigger layouts than a normal post.' },
  { id: 'news', label: 'News', group: 'Content', hint: 'News sources the app reads from.' },
  { id: 'eventrequests', label: 'Event requests', group: 'Content', hint: 'Events students sent in. Approve them to show on Discover, or reject with a reason.' },
  { id: 'events', label: 'Events', group: 'Content', hint: 'Things happening on campus. Ended events are removed for you.' },
  { id: 'places', label: 'Places', group: 'Content', hint: 'Places to visit around campus.' },
  { id: 'shops', label: 'Shops', group: 'Content', hint: 'Shops and their products.' },
  { id: 'gameart', label: 'Game pictures', group: 'Content', hint: 'Pictures used inside the games.' },
  { id: 'categories', label: 'Categories', group: 'Content', hint: 'Groups used to sort events, places and more.' },
  { id: 'rewards', label: 'Rewards and orders', group: 'Store', hint: 'Orders to hand over, the items students can get, and special offers.' },
  { id: 'fpstore', label: 'Friend Points store', group: 'Store', hint: 'The store students spend Friend Points in. Add products, then send one announcement.' },
  { id: 'delivery', label: 'Delivery places', group: 'Store', ownerOnly: true, hint: 'Where students can collect their orders.' },
  { id: 'banners', label: 'Banners', group: 'Store', ownerOnly: true, hint: 'Animated profile banners: price, rarity, limit and dates.' },
  { id: 'styleshop', label: 'Style shop', group: 'Store', ownerOnly: true, hint: 'Profile colours, backgrounds, frames, layouts and badges students buy: prices, limits, on or off.' },
  { id: 'pagex', label: 'Page X', group: 'Store', ownerOnly: true, hint: 'The half-price surprise that appears for active students.' },
  { id: 'students', label: 'Students', group: 'People', ownerOnly: true, hint: 'Find a student, adjust points, or suspend an account.' },
  { id: 'team', label: 'Team', group: 'People', ownerOnly: true, hint: 'Who can use this admin area.' },
  { id: 'teamview', label: 'The team', group: 'People', hint: 'See who else is an admin with you.' },
  { id: 'badges', label: 'Special badges', group: 'People', ownerOnly: true, hint: 'Badges that carry abilities: give, take back, and see what holders do.' },
  { id: 'behaviour', label: 'How people use it', group: 'People', ownerOnly: true, hint: 'Group totals from daily usage summaries: busiest sections, games, notifications. No names.' },
  { id: 'vendors', label: 'Vendors', group: 'People', ownerOnly: true, hint: 'Make a vendor account and link their ads. Vendors see only their own ad numbers.' },
  { id: 'feedbrain', label: 'Feed brain', group: 'People', ownerOnly: true, hint: 'How the Feed learns: what students read and hide, the dials, and the topic word lists.' },
  { id: 'spread', label: 'Spread', group: 'People', ownerOnly: true, hint: 'Student posts: real and shown views, the slow view boost, and when view counts appear.' },
  { id: 'feedback', label: 'Feedback', group: 'People', hint: 'What students sent in: bugs, ideas and questions.' },
  { id: 'invites', label: 'Invite link', group: 'People', ownerOnly: true, hint: 'Points for students who bring friends with their link.' },
  { id: 'findfriend', label: 'Find a Friend', group: 'Games', ownerOnly: true, hint: 'Challenges where students scan each other to earn Friend Points.' },
  { id: 'gamechallenges', label: 'Game challenges', group: 'Games', ownerOnly: true, hint: 'Special game events and their prizes.' },
  { id: 'gallery', label: 'Game gallery', group: 'Games', ownerOnly: true, hint: 'Add, switch off or remove gallery games. Includes a 10-level test game.' },
  { id: 'games', label: 'Game points', group: 'Games', ownerOnly: true, hint: 'How many points each game gives.' },
  { id: 'treasure', label: 'Treasure Hunt', group: 'Games', ownerOnly: true, hint: 'Hidden codes students can find around campus.' },
  { id: 'ads', label: 'Ads', group: 'Promote', ownerOnly: true, hint: 'Ads shown inside the app and what they earn.' },
  { id: 'dailynotes', label: 'Daily notifications', group: 'Promote', ownerOnly: true, hint: 'Messages sent to students on a schedule.' },
  { id: 'anonymous', label: 'Anonymous nights', group: 'Content', hint: 'Remove or hide anonymous posts. The owner also boosts views, controls the feed and can look up secret IDs.' },
  { id: 'community', label: 'Community links', group: 'Promote', ownerOnly: true, hint: 'WhatsApp, Instagram, TikTok and other places students can join. Shown on the About page.' },
  { id: 'share', label: 'Share link (QR code)', group: 'Promote', ownerOnly: true, hint: 'The link and QR code for sharing the app.' },
  { id: 'crossmix', label: 'Where content appears', group: 'Promote', ownerOnly: true, hint: 'Which content shows up on which screen.' },
  { id: 'points', label: 'Points and limits', group: 'Control', ownerOnly: true, hint: 'Daily limits and point rules.' },
  { id: 'security', label: 'Security', group: 'Control', ownerOnly: true, hint: 'Flags, slow-downs and anything unusual.' },
  { id: 'analysis', label: 'Analysis', group: 'Control', ownerOnly: true, hint: 'Numbers on how the app is used.' },
  { id: 'campus', label: 'Campus location (weather)', group: 'Control', ownerOnly: true, hint: 'The place used for the weather card.' },
  { id: 'cleanup', label: 'Storage cleanup', group: 'Control', ownerOnly: true, hint: 'Find and remove unused uploaded files.' },
];

const GROUP_ORDER: Section['group'][] = ['Content', 'Store', 'People', 'Games', 'Promote', 'Control'];

function Dashboard({ role }: { role: Role }) {
  const owner = isOwnerRole(role);
  const editor = isEditorRole(role);
  // A content editor sees only Billboards and Events. Admins see Content. The owner sees everything.
  const available = sections.filter((s) => (editor ? s.id === 'billboards' || s.id === 'events' || s.id === 'announcements' : owner ? s.id !== 'teamview' : !s.ownerOnly));
  const [tab, setTab] = useState<Tab>(owner ? 'students' : editor ? 'announcements' : 'announcements');
  const [menuOpen, setMenuOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<Section['group'] | null>(null);
  useOverscrollSpring('.admin-main');
  const menuTitleId = useId();
  // Events that ended are removed (with their pictures) whenever an admin opens the dashboard.
  useEffect(() => {
    void purgeEndedEvents();
  }, []);
  const current = available.find((s) => s.id === tab) ?? available[0];

  return (
    <Shell role={role}>
      <div className="admin-switcher">
        <p className="admin-switcher__current">{current.label}</p>
        <Button variant="secondary" onClick={() => setMenuOpen(true)}>
          Menu
        </Button>
      </div>
      <AdminWelcome role={owner ? 'owner' : editor ? 'editor' : 'admin'} onOpenMenu={() => setMenuOpen(true)} />
      <p className="admin-hint">{current.hint}</p>

      <Modal open={menuOpen} onClose={() => setMenuOpen(false)} labelledBy={menuTitleId}>
        <div className="admin-menu">
          <h2 id={menuTitleId}>Go to</h2>
          {GROUP_ORDER.map((group) => {
            const items = available.filter((s) => s.group === group);
            if (items.length === 0) return null;
            const open = openGroup === group;
            const holdsCurrent = items.some((s) => s.id === tab);
            return (
              <div key={group} className={`admin-menu__group${open ? ' admin-menu__group--open' : ''}`}>
                <button type="button" className="admin-menu__head" aria-expanded={open} onClick={() => setOpenGroup(open ? null : group)}>
                  <span>{group}</span>
                  {holdsCurrent && <span className="admin-menu__here" aria-label="You are here" />}
                  <span className="admin-menu__count">{items.length}</span>
                  <span className="admin-menu__chev" aria-hidden="true" />
                </button>
                <div className="admin-menu__body">
                  <div>
                    {items.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        tabIndex={open ? 0 : -1}
                        aria-current={s.id === tab ? 'page' : undefined}
                        onClick={() => {
                          setTab(s.id);
                          setMenuOpen(false);
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
          <Button variant="ghost" onClick={() => setMenuOpen(false)}>
            Close
          </Button>
        </div>
      </Modal>

      <div className="admin-page" key={current.id}>
      {tab === 'students' && owner && <StudentsPage />}
      {tab === 'team' && owner && <TeamPage />}
      {tab === 'badges' && owner && <BadgesAdminPage />}
      {tab === 'behaviour' && owner && <BehaviourAdminPage />}
      {tab === 'vendors' && owner && <VendorsAdminPage />}
      {tab === 'teamview' && !owner && <AdminTeamViewPage />}
      {tab === 'rewards' && <RewardsAdminPage />}
      {tab === 'fpstore' && <FpStoreAdminPage owner={owner} />}
      {tab === 'pagex' && owner && <PageXAdminPage />}
      {tab === 'banners' && owner && <BannersAdminPage />}
      {tab === 'styleshop' && owner && <StyleShopAdminPage />}
      {tab === 'feedbrain' && owner && <FeedBrainPage />}
      {tab === 'invites' && owner && <InviteAdminPage />}
      {tab === 'points' && owner && <PointsAdminPage />}
      {tab === 'analysis' && owner && <AnalysisPage />}
      {tab === 'treasure' && owner && <TreasureAdminPage />}
      {tab === 'crossmix' && owner && <CrossMixPage />}
      {tab === 'games' && owner && <GamesAdminPage />}
      {tab === 'gallery' && owner && <GalleryAdminPage />}
      {tab === 'announcements' && <AnnouncementsPage />}
      {tab === 'billboards' && <BillboardsAdminPage />}
      {tab === 'gameart' && <GameArtPage />}
      {tab === 'news' && <NewsAdminPage />}
      {tab === 'events' && <EventsPage />}
      {tab === 'eventrequests' && <EventRequestsPage />}
      {tab === 'places' && <PlacesPage />}
      {tab === 'shops' && <ShopsPage />}
      {tab === 'spread' && owner && <SpreadAdminPage />}
      {tab === 'feedback' && <FeedbackPage />}
      {tab === 'ads' && owner && <AdsPage />}
      {tab === 'findfriend' && owner && <FindFriendAdminPage />}
      {tab === 'share' && owner && <ShareLinkPage />}
      {tab === 'campus' && owner && <CampusPage />}
      {tab === 'gamechallenges' && owner && <GameChallengesPage />}
      {tab === 'dailynotes' && owner && <DailyNotificationsPage />}
      {tab === 'delivery' && owner && <DeliveryPage />}
      {tab === 'security' && owner && <SecurityPage />}
      {tab === 'cleanup' && owner && <StorageCleanupPage />}
      {tab === 'categories' && <CategoriesPage />}
      {tab === 'community' && owner && <CommunityAdminPage />}
      {tab === 'anonymous' && <AnonymousAdminPage owner={owner} />}
      </div>
    </Shell>
  );
}

export default function AdminApp() {
  const auth = useAuth();

  useEffect(() => {
    document.title = 'Admin · Snacktic';
  }, []);

  if (auth.status === 'loading') {
    return (
      <Shell>
        <Loading label="Checking your access" />
      </Shell>
    );
  }

  if (auth.status === 'unconfigured') {
    return (
      <Shell>
        <EmptyState title="The database isn't connected yet">
          Add your Supabase keys to .env.local and restart the app.
        </EmptyState>
      </Shell>
    );
  }

  if (auth.status === 'signed-out') {
    return (
      <Shell>
        <EmptyState title="Sign in to continue" action={<Button to="/profile">Go to Profile</Button>}>
          Sign in with your admin account from the Profile tab, then come back here.
        </EmptyState>
      </Shell>
    );
  }

  if (auth.status === 'error' || !auth.profile) {
    return (
      <Shell>
        <EmptyState title="We couldn't check your access" action={<Button onClick={auth.retry}>Try again</Button>}>
          Check your connection and try again.
        </EmptyState>
      </Shell>
    );
  }

  if (!isAdminRole(auth.profile.role)) {
    return (
      <Shell>
        <EmptyState title="This area is for the Snacktic team" action={<Button to="/">Back to the app</Button>}>
          Your account doesn't have access here.
        </EmptyState>
      </Shell>
    );
  }

  return <Dashboard role={auth.profile.role} />;
}
