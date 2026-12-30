import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/variables.css';
import './styles/typography.css';
import './styles/global.css';
import './core/app.css';
import './shared/components/components.css';
import './styles/responsive.css';
import './styles/polish.css';
import './styles/pop.css';
import App from './core/App';
import { ErrorBoundary, recoverOnceFromStaleFiles } from './core/ErrorBoundary';
import { AuthProvider } from './features/authentication';
import { registerPwa } from './pwa/registration';
import { initTapFeedback } from './shared/tapFeedback';
import { initTabGlide } from './shared/tabGlide';
import { initLastTap } from './shared/lastTap';
import { initTheme } from './shared/theme';
import { applyLook } from './shared/look';
import { rememberEventLink } from './features/events/goingService';

// A shared event link opens Discover, where that event opens by itself.
if (rememberEventLink()?.ev) window.location.hash = '#/discover';

// A file from an old version is missing after an update: clean up and reload once.
window.addEventListener('vite:preloadError', (e) => { e.preventDefault(); recoverOnceFromStaleFiles('Importing a module script failed'); });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);

initTheme();
applyLook();
registerPwa();
initTapFeedback();
initTabGlide();
initLastTap();
