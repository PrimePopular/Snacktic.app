import { Suspense, useEffect, useState } from 'react';
import { lazyPage } from './lazyPage';
import { useAuth } from '../features/authentication';
import { FindFriendTag, ReferralClaimer } from '../features/find-a-friend';
import { PageXLauncher } from '../features/page-x';
import { InviteClaimer } from '../features/invites';
import { SignupStrip } from '../features/authentication';
import { AnnouncementStrip } from '../features/announcements';
import { ToastHost } from '../shared/toast';
import { BadgeMoment, PageTracker } from '../features/badges';
import { InterestAsk } from '../features/recommendations';
import { BadgeOffer } from '../features/badges';
import { BehaviourTracker } from '../features/behaviour';
import { Onboarding, TourClaimer } from '../features/onboarding';
import { TreasureClaimer } from '../features/treasure';
import { PushPrompt } from '../features/push';
import { UpdateBanner } from '../pwa/UpdateBanner';
import { flushPendingResults } from '../features/points';
import HomePage from '../pages/home/HomePage';
import { Button, EmptyState, Loading } from '../shared/components';
import { useOverscrollSpring } from '../shared/useOverscrollSpring';
import { AppNav } from './AppNav';
import { Splash } from './Splash';
import { TopBar } from './TopBar';
import { Router, useRoutePath } from './router';
import type { RouteDef } from './router';

// Downloaded only when opened, so the first screen loads fast.
const AdminApp = lazyPage(() => import('../admin/AdminApp'));
const InviteLandingPage = lazyPage(() => import('../pages/invites/InviteLandingPage'));
const TreasurePage = lazyPage(() => import('../pages/treasure/TreasurePage'));
const FindFriendPage = lazyPage(() => import('../pages/find-a-friend/FindFriendPage'));
const ReferralLandingPage = lazyPage(() => import('../pages/find-a-friend/ReferralLandingPage'));
const SupportPage = lazyPage(() => import('../pages/support/SupportPage'));
const BillboardsPage = lazyPage(() => import('../pages/billboards/BillboardsPage'));
const DiscoverPage = lazyPage(() => import('../pages/discover/DiscoverPage'));
const DuoPage = lazyPage(() => import('../pages/duo/DuoPage'));
const DuoMatchPage = lazyPage(() => import('../pages/duo/DuoMatchPage'));
const DuoJoinPage = lazyPage(() => import('../pages/duo/DuoJoinPage'));
const DuoPracticePage = lazyPage(() => import('../pages/duo/DuoPracticePage'));
const DuoGamePage = lazyPage(() => import('../pages/duo/DuoGamePage'));
const GalleryPage = lazyPage(() => import('../pages/games/GalleryPage'));
const GalleryPlayPage = lazyPage(() => import('../pages/games/GalleryPlayPage'));
const GamesPage = lazyPage(() => import('../pages/games/GamesPage'));
const NewsPage = lazyPage(() => import('../pages/news/NewsPage'));
const FairPlayPage = lazyPage(() => import('../pages/profile/FairPlayPage'));
const AboutPage = lazyPage(() => import('../pages/profile/AboutPage'));
const TermsPage = lazyPage(() => import('../pages/profile/TermsPage'));
const MyEventsPage = lazyPage(() => import('../pages/events/MyEventsPage'));
const SavedEventsPage = lazyPage(() => import('../pages/events/SavedEventsPage'));
const AnonymousPage = lazyPage(() => import('../pages/anonymous/AnonymousPage'));
const PrivacyPage = lazyPage(() => import('../pages/profile/PrivacyPage'));
const ProfilePage = lazyPage(() => import('../pages/profile/ProfilePage'));
const ResetPasswordPage = lazyPage(() => import('../pages/profile/ResetPasswordPage'));
const RewardsPage = lazyPage(() => import('../pages/rewards/RewardsPage'));
const FpStorePage = lazyPage(() => import('../pages/fp-store/FpStorePage'));
const VendorApp = lazyPage(() => import('../vendor/VendorApp').then((m) => ({ default: m.VendorApp })));
const GameHost = lazyPage(() => import('../pages/games/GameHost').then((m) => ({ default: m.GameHost })));
const SpecialEventHost = lazyPage(() => import('../pages/games/SpecialEventHost').then((m) => ({ default: m.SpecialEventHost })));

/**
 * The route table. Foundation-owned: other developers do not add routes here directly.
 * Ask the Foundation developer, or add the route in your Pull Request description.
 */
const routes: RouteDef[] = [
  { path: '/', title: 'Home', render: () => <HomePage /> },
  { path: '/discover', title: 'Discover', render: () => <DiscoverPage /> },
  { path: '/news', title: 'News', render: () => <NewsPage /> },
  { path: '/billboards', title: 'Feed', render: () => <BillboardsPage /> },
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
  // Once the first screen is up, quietly fetch the main tabs so they open instantly.
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return undefined;
    const warm = () => {
      void import('../pages/discover/DiscoverPage');
      void import('../pages/billboards/BillboardsPage');
      void import('../pages/games/GamesPage');
      void import('../pages/rewards/RewardsPage');
      void import('../pages/profile/ProfilePage');
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(warm); else window.setTimeout(warm, 3000);
    return undefined;
  }, []);
  // The opening animation plays once each time the app is opened (not again while moving around).
  const [splash, setSplash] = useState(() => !splashAlreadyShown());

  // The admin dashboard is its own app, separate from the student shell.
  if (path === '/admin' || path.startsWith('/admin/')) {
    return <Suspense fallback={<Loading label="Loading" />}><AdminApp /></Suspense>;
  }

  // Vendors get their own screen, not the student app.
  if (auth.status === 'signed-in' && auth.profile?.role === 'vendor') {
    return (
      <>
        <BehaviourTracker />
        <Suspense fallback={<Loading label="Loading" />}><VendorApp /></Suspense>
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
        <AnnouncementStrip />
        <ToastHost />
        <BadgeMoment />
      <PageTracker />
      <InterestAsk />
        <Suspense fallback={<Loading label="Loading" />}>
          <Router routes={routes} notFound={notFound} />
        </Suspense>
      </main>
      <AppNav />
    </div>
  );
}
