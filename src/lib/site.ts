/** Public links and the web-tool path. Change DESKTOP_DOWNLOAD_URL if the installer feed moves. */
export const DESKTOP_DOWNLOAD_URL = 'https://github.com/hamlet2k/sc-mapper-releases/releases/latest/download/SC-Mapper-setup.exe';
export const KOFI_URL = 'https://ko-fi.com/hamlet2k';
export const REPO_URL = 'https://github.com/hamlet2k/sc-mapper';
export const FEEDBACK_URL = 'https://github.com/hamlet2k/sc-mapper/issues/new';

/** Stable path of the existing browser tool. Saved localStorage / IndexedDB stay on this origin. */
export const APP_PATH = '/app';

export const PROFILE_STORAGE_KEY = 'sc-mapper:v1';
export const SLOTS_STORAGE_KEY = 'sc-mapper:slots:v1';
export const TEMPLATES_STORAGE_KEY = 'sc-mapper:templates';
export const TEMPLATES_DB = 'sc-mapper-templates';

export function isAppPath(pathname: string): boolean {
  return pathname === APP_PATH || pathname.startsWith(`${APP_PATH}/`);
}

/**
 * The web tool historically lived at `/` with no path routes. A query or hash on the site root
 * (for example `?tab=feedback`) still belongs to the tool, so send it to `/app` unchanged.
 */
export function shouldRedirectRootToApp(pathname: string, search: string, hash: string): boolean {
  if (isAppPath(pathname)) return false;
  if (pathname !== '/' && pathname !== '') return false;
  const hasSearch = search !== '' && search !== '?';
  const hasHash = hash !== '' && hash !== '#';
  return hasSearch || hasHash;
}

export function appUrlFromRoot(search: string, hash: string): string {
  return `${APP_PATH}${search}${hash}`;
}

/** True when this browser already has web-tool work (profiles, slot mappings, or user templates). */
export function hasLocalWebData(): boolean {
  try {
    const persisted = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) ?? 'null') as { profiles?: unknown } | null;
    if (persisted && Array.isArray(persisted.profiles) && persisted.profiles.length > 0) return true;
    const slots = JSON.parse(localStorage.getItem(SLOTS_STORAGE_KEY) ?? 'null') as Record<string, unknown> | null;
    if (slots && typeof slots === 'object' && !Array.isArray(slots) && Object.keys(slots).length > 0) return true;
    const templates = JSON.parse(localStorage.getItem(TEMPLATES_STORAGE_KEY) ?? 'null') as unknown;
    if (Array.isArray(templates) && templates.length > 0) return true;
  } catch { /* ignore unreadable storage */ }
  return false;
}

/** IndexedDB holds user templates when the localStorage fallback was not used. Never creates the database. */
export async function hasLocalTemplateDb(): Promise<boolean> {
  try {
    if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return false;
    const listed = await indexedDB.databases();
    if (!listed.some((d) => d.name === TEMPLATES_DB)) return false;
    return await new Promise((resolve) => {
      const req = indexedDB.open(TEMPLATES_DB);
      req.onerror = () => resolve(false);
      req.onsuccess = () => {
        const db = req.result;
        try {
          if (!db.objectStoreNames.contains('templates')) { db.close(); resolve(false); return; }
          const count = db.transaction('templates', 'readonly').objectStore('templates').count();
          count.onsuccess = () => { db.close(); resolve(count.result > 0); };
          count.onerror = () => { db.close(); resolve(false); };
        } catch {
          db.close();
          resolve(false);
        }
      };
    });
  } catch {
    return false;
  }
}

/** If the current URL is the site root with a tool query or hash, rewrite it to `/app` in place. */
export function redirectRootToAppIfNeeded(): boolean {
  if (!shouldRedirectRootToApp(location.pathname, location.search, location.hash)) return false;
  history.replaceState(null, '', appUrlFromRoot(location.search, location.hash));
  return true;
}
