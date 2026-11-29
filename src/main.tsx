import { StrictMode, useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { Landing } from './Landing';
import { startFeedbackTrail } from './feedback/context';
import { listenForStaleBuild } from './lib/staleBuild';
import { isAppPath, redirectRootToAppIfNeeded } from './lib/site';

listenForStaleBuild();
startFeedbackTrail();

function Root() {
  const [path, setPath] = useState(() => {
    redirectRootToAppIfNeeded();
    return window.location.pathname;
  });
  const onApp = isAppPath(path);
  const [App, setApp] = useState<ComponentType | null>(null);

  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  useEffect(() => {
    if (!onApp) return;
    let cancelled = false;
    void import('./App').then((mod) => {
      if (!cancelled) setApp(() => mod.default);
    });
    return () => { cancelled = true; };
  }, [onApp]);

  if (!onApp) return <Landing />;
  if (!App) {
    return (
      <div className="flex h-full items-center justify-center font-display text-sm font-semibold uppercase tracking-wider text-slate-400" data-testid="app-loading">
        Loading…
      </div>
    );
  }
  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
