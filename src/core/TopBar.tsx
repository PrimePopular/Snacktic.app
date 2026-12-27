import { useEffect, useState } from 'react';
import { useAuth } from '../features/authentication';
import { NotificationsBell } from '../features/notifications';
import { ShareButton } from '../features/share';
import { getBalance, POINTS_CHANGED_EVENT } from '../features/points';
import { useCountUp } from '../shared/useCountUp';
import { Logo } from '../shared/components';
import { touchDevice, useAnonStatus } from '../features/anonymous';
import { useMyLook } from '../pages/profile/profileLook';
import { Link, navigate, pathBeforeProfile, useRoutePath } from './router';

/**
 * The bar at the top of every screen: the logo, the student's Crumb Points, and their profile.
 * The balance refreshes whenever something changes it (a game, a gift, an order).
 */
export function TopBar() {
  const auth = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const counted = useCountUp(balance);
  const path = useRoutePath();
  useEffect(() => {
    if (auth.status === 'signed-in') void touchDevice();
  }, [auth.status]);
  // On anonymous night a soft ring pulses around the profile button, so people who know can find it.
  const anonOpen = useAnonStatus(auth.status === 'signed-in').open && auth.status === 'signed-in';
  // Tapping the profile button while already in Profile takes you back to where you were.
  const toggleProfile = (event: { preventDefault: () => void }) => {
    if (!path.startsWith('/profile')) return;
    event.preventDefault();
    navigate(pathBeforeProfile());
  };

  useEffect(() => {
    if (auth.status !== 'signed-in') {
      setBalance(null);
      return;
    }
    let active = true;
    const load = () => {
      getBalance()
        .then((value) => active && setBalance(value))
        .catch(() => undefined); // keep showing the last number if the connection drops
    };
    load();
    // Points can change somewhere else (a gift from a friend, points from the team): check again now and then.
    const timer = window.setInterval(() => document.visibilityState === 'visible' && load(), 90_000);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(POINTS_CHANGED_EVENT, load);
    window.addEventListener('online', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(POINTS_CHANGED_EVENT, load);
      window.removeEventListener('online', load);
    };
  }, [auth.status]);

  const initial = auth.profile?.username.charAt(0).toUpperCase() ?? '';
  const look = useMyLook(auth.profile?.id);

  return (
    <header className="top-bar">
      <Link to="/" className="top-bar__brand" aria-label="Snacktic home">
        <Logo size={30} showWordmark />
      </Link>
      <div className="top-bar__right">
        <ShareButton />
        <NotificationsBell />
        {balance !== null && (
          <Link to="/rewards" className="points-chip" data-tour="points" aria-label={`${balance} Crumb Points. Open Rewards`}>
            <span className="points-chip__coin" aria-hidden="true" />
            <span className={`points-chip__num ${counted.rose ? 'points-chip__num--rose' : ''}`}>{counted.value.toLocaleString()}</span>
          </Link>
        )}
        {auth.status === 'signed-in' ? (
          <Link to="/profile" className={`avatar-button${anonOpen ? ' avatar-button--ring' : ''}`} aria-label="Your profile" onClick={toggleProfile}>
            {look.avatarUrl ? <img src={look.avatarUrl} alt="" className="avatar-button__img" /> : initial}
          </Link>
        ) : (
          <Link to="/profile" className="top-bar__signin" onClick={toggleProfile}>
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
