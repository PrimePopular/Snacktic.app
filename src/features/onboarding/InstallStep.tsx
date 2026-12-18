import { runInstall, useInstallState } from '../../pwa/install';
import { isIosDevice } from '../../pwa/platform';

/**
 * The install part of the tour. A real "Install Snacktic" button when the browser allows it. Otherwise clear steps for the phone,
 * with an arrow pointing at the part of the screen to use (the browser menu on Android, the Share button on iPhone).
 */
export function InstallStep() {
  const state = useInstallState();
  const ua = navigator.userAgent;
  const ios = isIosDevice();
  const android = /android/i.test(ua);

  if (state === 'installed') return <p className="install-step__done">Snacktic is already on your home screen.</p>;

  if (state === 'offer') {
    return (
      <div className="install-step">
        <button type="button" className="signup-cta" onClick={() => void runInstall()}>
          Install Snacktic
        </button>
        <p className="text-small text-secondary">One tap. It opens like any other app and loads fast.</p>
      </div>
    );
  }

  if (ios) {
    return (
      <div className="install-step">
        <ol className="install-step__list">
          <li>Open Snacktic in <strong>Safari</strong>.</li>
          <li>Tap the <strong>Share</strong> button at the bottom of the screen (the square with an arrow).</li>
          <li>Scroll down, tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
        </ol>
        <span className="install-arrow install-arrow--bottom" aria-hidden="true">
          Share is down here
        </span>
      </div>
    );
  }

  return (
    <div className="install-step">
      <ol className="install-step__list">
        {android ? (
          <>
            <li>Tap the <strong>menu</strong> in your browser (the three dots, usually at the top right).</li>
            <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
          </>
        ) : (
          <>
            <li>Look for the <strong>install icon</strong> at the right end of the address bar.</li>
            <li>Or open the browser menu and choose <strong>Install Snacktic</strong>.</li>
          </>
        )}
      </ol>
      <span className="install-arrow install-arrow--top" aria-hidden="true">
        Menu is up here
      </span>
    </div>
  );
}
