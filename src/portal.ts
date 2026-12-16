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

const deadzone = document.querySelector<HTMLInputElement>('#deadzone')!;
const stick = document.querySelector<HTMLInputElement>('#stick')!;
function previewAxis() {
  const d = deadzone.valueAsNumber / 100;
  const x = stick.valueAsNumber / 100;
  const y = Math.sign(x) * Math.max(0, Math.abs(x) - d) / (1 - d);
  document.getElementById('raw')!.textContent = stick.value + '%';
  document.getElementById('result')!.textContent = Math.round(y * 100) + '%';
  document.querySelector<HTMLOutputElement>('output[for="deadzone"]')!.value = deadzone.value + '%';
  document.getElementById('zone')!.setAttribute('x', String(200 - 184 * d));
  document.getElementById('zone')!.setAttribute('width', String(368 * d));
  document.getElementById('response')!.setAttribute('d', `M16 179L${200 - 184 * d} 95H${200 + 184 * d}L384 11`);
  document.getElementById('marker')!.setAttribute('cx', String(200 + 184 * x));
  document.getElementById('marker')!.setAttribute('cy', String(95 - 84 * y));
  document.getElementById('tip')!.textContent = y === 0 ? 'Output centered. Move the stick to try the response beyond the deadzone.'
    : x === 0.06 ? 'Try a 6% deadzone to cancel the simulated drift.' : 'Reset to simulate 6% drift again.';
}
deadzone.addEventListener('input', previewAxis);
stick.addEventListener('input', previewAxis);
document.getElementById('reset')!.addEventListener('click', () => {
  deadzone.value = '0';
  stick.value = '6';
  previewAxis();
});
previewAxis();
