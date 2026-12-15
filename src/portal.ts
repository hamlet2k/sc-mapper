import { APP_PATH, appUrlFromRoot, shouldRedirectRootToApp, hasLocalTemplateDb, hasLocalWebData } from './lib/site';

// Keep old editor bookmarks on the origin that owns their local storage.
if (shouldRedirectRootToApp(location.pathname, location.search, location.hash)) {
  location.replace(appUrlFromRoot(location.search, location.hash));
} else {
  const legacy = document.querySelector<HTMLAnchorElement>('.legacy a')!;
  if (location.hostname !== 'starcontrols.app') legacy.href = APP_PATH;
  // Some browser profiles were saved on the new domain during the transition.
  const showLocal = () => { document.getElementById('local-work')!.hidden = false; };
  if (hasLocalWebData()) showLocal();
  else void hasLocalTemplateDb().then(found => { if (found) showLocal(); });
}
