import { useEffect, useState } from 'react';
import { Ico, type IconName } from './components/icons';
import {
  APP_PATH, DESKTOP_DOWNLOAD_URL, KOFI_URL, REPO_URL,
  hasLocalTemplateDb, hasLocalWebData,
} from './lib/site';

const TITLE = 'SC Mapper · Star Citizen keybind mapper';
const PITCH = 'The Windows app for Star Citizen keybinds — pictures of your sticks, templates you can edit, and a sheet you can print.';

const SHOTS: { src: string; alt: string; caption: string }[] = [
  {
    src: '/landing/device.webp',
    alt: 'SC Mapper showing a MOZA flight stick photo with a labelled callout on each button, hat and axis',
    caption: 'A picture of your controller, with a callout on every control',
  },
  {
    src: '/landing/overview.webp',
    alt: 'SC Mapper Devices list: each connected stick, throttle and panel with its own mapping profile and template',
    caption: 'Mappings stay with the device, not the js1 / js2 slot',
  },
  {
    src: '/landing/templates.webp',
    alt: 'The template editor, with a device photo on a grid and callouts being placed on its controls',
    caption: 'Build or customize a template: your photo, your callouts',
  },
  {
    src: '/landing/sheet.webp',
    alt: 'The printable mapping sheet, with the device picture, labelled controls, and options to save as PDF or PNG',
    caption: 'Print or save a mapping sheet of the layout',
  },
];

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'slots',
    title: 'Device-keyed profiles',
    body: 'Bindings follow the stick, not the js1 / js2 slot, so unplugging or rearranging hardware does not scramble the map.',
  },
  {
    icon: 'joystick',
    title: 'Pictures with callouts',
    body: 'See every button, hat and axis on a photo of the device, and the actions bound to it. Callouts light up as you press.',
  },
  {
    icon: 'edit',
    title: 'Template editor',
    body: 'Customize a built-in template or make your own: add a photo, place callouts, remove the background, and share the file.',
  },
  {
    icon: 'eye',
    title: 'In-game change detection',
    body: "When you change binds in Star Citizen, the app notices and lets you keep the game's version or yours.",
  },
  {
    icon: 'print',
    title: 'Printable mapping sheet',
    body: 'Print or save a sheet of the layout — the picture, the callouts, and a list of everything that is not on it.',
  },
  {
    icon: 'refresh',
    title: 'Auto-refresh on launch',
    body: 'When Star Citizen starts, the desktop app reloads the latest exported binds so you are looking at the live file.',
  },
];

function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M20 2 36 11v18L20 38 4 29V11z" />
      <path d="M20 9l9 5v12l-9 5-9-5V14z" opacity=".5" />
      <path d="M14 20h12M20 14v12" />
    </svg>
  );
}

const downloadClass = 'inline-flex items-center justify-center gap-2 rounded-md bg-hud px-5 py-3 font-display text-sm font-bold uppercase tracking-[0.16em] text-void shadow-[0_0_24px_-6px_rgba(79,216,255,.8)] transition hover:bg-hud2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hud';
const ghostClass = 'inline-flex items-center justify-center gap-2 rounded-md border border-hud/40 bg-hud/5 px-5 py-3 font-display text-sm font-semibold uppercase tracking-[0.16em] text-hud2 transition hover:border-hud hover:bg-hud/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hud';
const textLinkClass = 'inline-flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-wider text-slate-300 transition hover:text-hud2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hud';

export function Landing() {
  const [returning, setReturning] = useState(() => typeof localStorage !== 'undefined' && hasLocalWebData());

  useEffect(() => {
    document.title = TITLE;
    if (returning) return;
    void hasLocalTemplateDb().then((yes) => { if (yes) setReturning(true); });
  }, [returning]);

  return (
    <div className="relative min-h-full">
      <div className="scanline" />
      <header className="relative z-30 border-b border-edge bg-panel/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Logo className="h-7 w-7 shrink-0 text-hud drop-shadow-[0_0_8px_rgba(79,216,255,.6)]" />
          <span className="glow-text font-display text-lg font-bold uppercase leading-none tracking-[0.16em] text-hud2 sm:text-xl sm:tracking-[0.25em]">SC Mapper</span>
          <nav className="ml-auto flex items-center gap-2 sm:gap-3" aria-label="Site">
            <a href="/library/" className="rounded px-2 py-1 text-sm text-slate-300 hover:text-hud2">Profile library</a>
            <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" data-testid="kofi-link" aria-label="Support on Ko-fi (opens in a new tab)"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-hud/40 bg-hud/5 px-2 text-slate-300 transition hover:border-hud hover:text-hud2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hud sm:px-2.5">
              <Ico name="coffee" className="h-4 w-4" />
              <span className="hidden font-display text-xs font-semibold uppercase tracking-wider sm:inline">Ko-fi</span>
            </a>
            <a href={APP_PATH} data-testid="open-web-version" className={textLinkClass}>
              <span className="sm:hidden">Web version</span>
              <span className="hidden sm:inline">Open the web version</span>
            </a>
          </nav>
        </div>
        {returning && (
          <div className="border-t border-hud/40 bg-hud/10" data-testid="returning-user-banner" role="status">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
              <p className="font-display text-sm font-semibold tracking-wide text-hud2">
                You already have mappings saved in this browser.
              </p>
              <a href={APP_PATH} data-testid="banner-open-web" className={`${downloadClass} px-4 py-2 text-xs`}>
                Open the web version
              </a>
            </div>
          </div>
        )}
      </header>

      <main className="relative z-10">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:py-16">
          <div>
            <p className="font-display text-xs font-semibold uppercase tracking-[0.28em] text-hud">Windows desktop app</p>
            <h1 className="glow-text mt-3 font-display text-4xl font-bold uppercase leading-none tracking-[0.08em] text-hud2 sm:text-5xl sm:tracking-[0.12em]">
              SC Mapper
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-slate-300 sm:text-lg">{PITCH}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <a href={DESKTOP_DOWNLOAD_URL} data-testid="download-windows" className={downloadClass}>
                <Ico name="import" className="h-4 w-4" />
                Download for Windows
              </a>
              <a href={APP_PATH} data-testid="hero-open-web" className={ghostClass}>
                Open the web version
              </a>
            </div>
            <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-slate-500">Free · Windows 10 or later · the browser tool stays at /app</p>
          </div>
          <figure className="hud-panel hud-corners overflow-hidden">
            <img src={SHOTS[0].src} alt={SHOTS[0].alt} width={1440} height={900} className="h-auto w-full" />
            <figcaption className="border-t border-edge px-4 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-slate-400">
              {SHOTS[0].caption}
            </figcaption>
          </figure>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6" aria-labelledby="features-heading">
          <h2 id="features-heading" className="font-display text-sm font-bold uppercase tracking-[0.22em] text-hud2">What it does</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="hud-panel rounded-md p-4">
                <div className="flex items-center gap-2 text-hud">
                  <Ico name={f.icon} className="h-4 w-4" />
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-hud2">{f.title}</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{f.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6" aria-labelledby="shots-heading">
          <h2 id="shots-heading" className="font-display text-sm font-bold uppercase tracking-[0.22em] text-hud2">Inside the app</h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {SHOTS.slice(1).map((s) => (
              <li key={s.src}>
                <figure className="hud-panel hud-corners overflow-hidden">
                  <img src={s.src} alt={s.alt} width={1440} height={900} className="h-auto w-full" />
                  <figcaption className="border-t border-edge px-3 py-2 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {s.caption}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>

        <section className="border-y border-edge bg-panel/60">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="font-display text-xl font-bold uppercase tracking-[0.16em] text-hud2">Get the desktop app</h2>
              <p className="mt-1 text-sm text-slate-300">Already using the browser tool? It is still here, with your saved mappings.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <a href={DESKTOP_DOWNLOAD_URL} className={downloadClass}>
                <Ico name="import" className="h-4 w-4" />
                Download for Windows
              </a>
              <a href={APP_PATH} className={ghostClass}>Open the web version</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto max-w-6xl px-4 py-8 text-xs leading-relaxed text-slate-500 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-hud2">Support on Ko-fi</a>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-hud2">Source on GitHub</a>
          <a href={APP_PATH} className="text-slate-400 hover:text-hud2">Web version</a>
        </div>
        <p className="mt-4 max-w-3xl">
          Unofficial fan project. Not affiliated with, endorsed by or sponsored by Cloud Imperium Games or Roberts Space Industries.
          Star Citizen® is a trademark of Cloud Imperium Rights LLC. Hardware names are used only to identify the devices.
        </p>
      </footer>
    </div>
  );
}
