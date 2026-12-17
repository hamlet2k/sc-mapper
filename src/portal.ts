import './axisDemo';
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

// Small, local simulations. No device access, game files or sign-in required.
const opacity = document.querySelector<HTMLInputElement>('#opacity')!;
const panel = document.querySelector<HTMLImageElement>('.panel')!;
const launcher = document.querySelector<HTMLButtonElement>('.launcher')!;
const compact = document.querySelector<HTMLButtonElement>('#compact')!;
const updateOpacity = () => {
  panel.style.opacity = String(opacity.valueAsNumber / 100);
  document.querySelector<HTMLOutputElement>('output[for="opacity"]')!.value = opacity.value + '%';
};
function setCompact(value: boolean) {
  panel.hidden = value;
  opacity.disabled = value;
  launcher.hidden = !value;
  compact.textContent = value ? 'Expand' : 'Minimize';
}
opacity.addEventListener('input', updateOpacity);
compact.addEventListener('click', () => setCompact(!panel.hidden));
launcher.addEventListener('click', () => { setCompact(false); compact.focus({ preventScroll: true }); });
updateOpacity();

// Keep the actual clear-panel rendering on top so labels stay solid at zero.
const mfdOpacity = document.querySelector<HTMLInputElement>('#mfd-opacity')!;
const mfdDemo = document.querySelector<HTMLElement>('.mfd-demo')!;
const updateMfd = () => {
  mfdDemo.style.setProperty('--mfd-opacity', String(mfdOpacity.valueAsNumber / 100));
  document.querySelector<HTMLOutputElement>('output[for="mfd-opacity"]')!.value = mfdOpacity.value + '%';
};
mfdOpacity.addEventListener('input', updateMfd);
updateMfd();
