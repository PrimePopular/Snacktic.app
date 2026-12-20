import { useEffect, useState } from 'react';
import AdminApp from '../admin/AdminApp';
import { useAuth } from '../features/authentication';
import { FindFriendTag, ReferralClaimer } from '../features/find-a-friend';
import { PageXLauncher } from '../features/page-x';
import { InviteClaimer } from '../features/invites';
import InviteLandingPage from '../pages/invites/InviteLandingPage';
import { SignupStrip } from '../features/authentication';
import { BadgeOffer } from '../features/badges';
import { BehaviourTracker } from '../features/behaviour';
import { VendorApp } from '../vendor/VendorApp';
import { Onboarding, TourClaimer } from '../features/onboarding';
import { TreasureClaimer } from '../features/treasure';
import TreasurePage from '../pages/treasure/TreasurePage';
import { PushPrompt } from '../features/push';
import { UpdateBanner } from '../pwa/UpdateBanner';
import FindFriendPage from '../pages/find-a-friend/FindFriendPage';
import ReferralLandingPage from '../pages/find-a-friend/ReferralLandingPage';
import SupportPage from '../pages/support/SupportPage';
import { flushPendingResults } from '../features/points';
import BillboardsPage from '../pages/billboards/BillboardsPage';
import DiscoverPage from '../pages/discover/DiscoverPage';
import { GameHost } from '../pages/games/GameHost';
import { SpecialEventHost } from '../pages/games/SpecialEventHost';
import DuoPage from '../pages/duo/DuoPage';
import DuoMatchPage from '../pages/duo/DuoMatchPage';
import DuoJoinPage from '../pages/duo/DuoJoinPage';
import DuoPracticePage from '../pages/duo/DuoPracticePage';
import DuoGamePage from '../pages/duo/DuoGamePage';
import GalleryPage from '../pages/games/GalleryPage';
import GalleryPlayPage from '../pages/games/GalleryPlayPage';
import GamesPage from '../pages/games/GamesPage';
import HomePage from '../pages/home/HomePage';
import NewsPage from '../pages/news/NewsPage';
import FairPlayPage from '../pages/profile/FairPlayPage';
import AboutPage from '../pages/profile/AboutPage';
import TermsPage from '../pages/profile/TermsPage';
import MyEventsPage from '../pages/events/MyEventsPage';
import SavedEventsPage from '../pages/events/SavedEventsPage';
import AnonymousPage from '../pages/anonymous/AnonymousPage';
import PrivacyPage from '../pages/profile/PrivacyPage';
import ProfilePage from '../pages/profile/ProfilePage';
import ResetPasswordPage from '../pages/profile/ResetPasswordPage';
import RewardsPage from '../pages/rewards/RewardsPage';
import FpStorePage from '../pages/fp-store/FpStorePage';
import { Button, EmptyState } from '../shared/components';
import { useOverscrollSpring } from '../shared/useOverscrollSpring';
import { AppNav } from './AppNav';
import { Splash } from './Splash';
import { TopBar } from './TopBar';
import { Router, useRoutePath } from './router';
import type { RouteDef } from './router';

/**
 * The route table. Foundation-owned: other developers do not add routes here directly.
 * Ask the Foundation developer, or add the route in your Pull Request description.
 */
const routes: RouteDef[] = [
  { path: '/', title: 'Home', render: () => <HomePage /> },
  { path: '/discover', title: 'Discover', render: () => <DiscoverPage /> },
  { path: '/news', title: 'News', render: () => <NewsPage /> },
  { path: '/billboards', title: 'Billboards', render: () => <BillboardsPage /> },
  { path: '/games', title: 'Games', render: () => <GamesPage /> },
  { path: '/duo', title: 'Play Together', render: () => <DuoPage /> },
  { path: '/duo/game/:game', title: 'Play Together', render: (p) => <DuoGamePage game={p.game} /> },
  { path: '/duo/game/:game/computer', title: 'Play the computer', render: (p) => <DuoPracticePage game={p.game} /> },
  { path: '/duo/join/:code', title: 'Join a match', render: (p) => <DuoJoinPage code={p.code} /> },
  { path: '/duo/:id', title: 'Play Together', render: (p) => <DuoMatchPage id={p.id} /> },
  { path: '/gallery', title: 'Game gallery', render: () => <GalleryPage /> },
  { path: '/gallery/:id', title: 'Game gallery', render: (p) => <GalleryPlayPage id={p.id} /> },
  { path: '/games/:id', title: 'Games', render: (p) => <GameHost id={p.id} /> },
  { path: '/games/events/:id', title: 'Special event', render: (p) => <SpecialEventHost id={p.id} /> },
  { path: '/find-a-friend', title: 'Find a Friend', render: () => <FindFriendPage /> },
  { path: '/support', title: 'Support', render: () => <SupportPage /> },
  { path: '/t/:token', title: 'Treasure', render: (p) => <TreasurePage token={p.token} /> },
  { path: '/i/:code', title: 'Invite', render: (p) => <InviteLandingPage code={p.code} /> },
  { path: '/r/:code', title: 'Invite', render: (p) => <ReferralLandingPage code={p.code} /> },
  { path: '/fp-store', title: 'Friend Points store', render: () => <FpStorePage /> },
  { path: '/rewards', title: 'Rewards', render: () => <RewardsPage /> },
  { path: '/rewards/:id', title: 'Rewards', render: (p) => <RewardsPage focusId={p.id} /> },
  { path: '/profile', title: 'Profile', render: () => <ProfilePage /> },
  { path: '/terms', title: 'Terms of Service', render: () => <TermsPage /> },
  { path: '/privacy', title: 'Privacy', render: () => <PrivacyPage /> },
  { path: '/fair-play', title: 'Fair play', render: () => <FairPlayPage /> },
  { path: '/anonymous', title: 'Anonymous nights', render: () => <AnonymousPage /> },
  { path: '/saved', title: 'Saved events', render: () => <SavedEventsPage /> },
  { path: '/my-events', title: 'Add your event', render: () => <MyEventsPage /> },
  { path: '/about', title: 'About Snacktic', render: () => <AboutPage /> },
  { path: '/reset-password', title: 'New password', render: () => <ResetPasswordPage /> },
];

const notFound = (
  <EmptyState title="We can't find that page" action={<Button to="/">Go to Home</Button>}>
    The link may be out of date.
  </EmptyState>
);

function focusMain() {
  document.getElementById('main-content')?.focus();
}

/** Sends game results that were waiting (guest results after signing in, or saved while offline). */
function usePendingResultsSync() {
  const auth = useAuth();
  useEffect(() => {
    if (auth.status !== 'signed-in') return;
    void flushPendingResults();
    const onOnline = () => void flushPendingResults();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [auth.status]);
}

const SPLASH_KEY = 'snacktic.splashSeen';

function splashAlreadyShown(): boolean {
  try {
    return sessionStorage.getItem(SPLASH_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const path = useRoutePath();
  usePendingResultsSync();
  const auth = useAuth();
  useOverscrollSpring('.app-main');
  // The opening animation plays once each time the app is opened (not again while moving around).
  const [splash, setSplash] = useState(() => !splashAlreadyShown());

  // The admin dashboard is its own app, separate from the student shell.
  if (path === '/admin' || path.startsWith('/admin/')) {
    return <AdminApp />;
  }

  // Vendors get their own screen, not the student app.
  if (auth.status === 'signed-in' && auth.profile?.role === 'vendor') {
    return (
      <>
        <BehaviourTracker />
        <VendorApp />
      </>
    );
  }

  return (
    <div className="app-shell">
      {splash && (
        <Splash
          onDone={() => {
            try {
              sessionStorage.setItem(SPLASH_KEY, '1');
            } catch {
              /* private mode: the animation may play again next time */
            }
            setSplash(false);
          }}
        />
      )}
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault(); // a real hash change would trigger the router
          focusMain();
        }}
      >
        Skip to content
      </a>
      <TopBar />
      <UpdateBanner />
      <ReferralClaimer />
      <InviteClaimer />
      <TreasureClaimer />
      <TourClaimer />
      <PushPrompt />
      <Onboarding ready={!splash} />
      <BadgeOffer />
      <BehaviourTracker />
      <FindFriendTag />
      <PageXLauncher />
      <main id="main-content" className="app-main" tabIndex={-1}>
        <SignupStrip />
        <Router routes={routes} notFound={notFound} />
      </main>
      <AppNav />
    </div>
  );
}
