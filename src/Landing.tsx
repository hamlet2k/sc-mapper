import { useEffect, useState } from 'react';
import { Ico, type IconName } from './components/icons';
import {
  APP_PATH, DESKTOP_DOWNLOAD_URL, KOFI_URL, REPO_URL,
  hasLocalTemplateDb, hasLocalWebData,
} from './lib/site';

const TITLE = 'SC Mapper for Windows · Star Citizen keybinds';
const PITCH = 'Map your stick, throttle and pedals by clicking their controls. Keep bindings with each device when joystick slots change, and see what changed in game.';

const SHOTS: { src: string; alt: string; caption: string }[] = [
  {
    src: '/landing/device.webp',
    alt: 'SC Mapper showing a MOZA flight stick photo with a labelled callout on each button, hat and axis',
    caption: 'MOZA flight stick with its Star Citizen bindings',
  },
  {
    src: '/landing/overview.webp',
    alt: 'SC Mapper Devices list: each connected stick, throttle and panel with its own mapping profile and template',
    caption: 'Devices and their assigned game slots',
  },
  {
    src: '/landing/templates.webp',
    alt: 'The template editor, with a device photo on a grid and callouts being placed on its controls',
    caption: 'Place callouts on your own controller photo',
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
    title: 'Keep your device mappings',
    body: 'Save bindings and curves with each controller. When Star Citizen changes its joystick order, match each device to its new slot.',
  },
  {
    icon: 'eye',
    title: 'Review in-game changes',
    body: 'When you edit a binding in Star Citizen, compare it with your saved mapping and choose which one to keep.',
  },
  {
    icon: 'export',
    title: 'Export straight to the game folder',
    body: 'Write the layout to your Star Citizen mappings folder, then load it from the in-game console while the game is running.',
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
          <span className="glow-text whitespace-nowrap font-display text-lg font-bold uppercase leading-none tracking-[0.16em] text-hud2 sm:text-xl sm:tracking-[0.25em]">SC Mapper</span>
          <nav className="ml-auto flex items-center gap-2 sm:gap-3" aria-label="Site">
            <a href="/library/" className="rounded px-2 py-1 text-sm text-slate-300 hover:text-hud2">Profile library</a>
            <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" data-testid="kofi-link" aria-label="Support on Ko-fi (opens in a new tab)"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-hud/40 bg-hud/5 px-2 text-slate-300 transition hover:border-hud hover:text-hud2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hud sm:px-2.5">
              <Ico name="coffee" className="h-4 w-4" />
              <span className="hidden font-display text-xs font-semibold uppercase tracking-wider sm:inline">Ko-fi</span>
            </a>
            <a href={DESKTOP_DOWNLOAD_URL} data-testid="header-download" aria-label="Download SC Mapper for Windows" className={textLinkClass}>
              <Ico name="export" className="h-4 w-4 text-hud" />
              <span className="sm:hidden">Download</span>
              <span className="hidden sm:inline">Windows download</span>
            </a>
          </nav>
        </div>
      </header>

      <main className="relative z-10">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:py-16">
          <div>
            <h1 className="glow-text max-w-lg font-display text-4xl font-bold uppercase leading-none tracking-wide text-hud2 sm:text-5xl">
              Star Citizen keybinds for Windows
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-slate-300 sm:text-lg">{PITCH}</p>
            <div className="mt-7">
              <a href={DESKTOP_DOWNLOAD_URL} data-testid="download-windows" className={downloadClass}>
                <Ico name="export" className="h-4 w-4" />
                Download for Windows
              </a>
              <p className="mt-2 text-xs text-slate-400">Free · Windows 10 or later · 64-bit</p>
            </div>
            {returning ? (
              <p className="mt-5 text-sm text-slate-300" data-testid="returning-user-banner">
                Your saved browser work ·{' '}
                <a href={APP_PATH} data-testid="banner-open-web" className="text-hud2 underline underline-offset-4 hover:text-white">Continue in the web editor</a>
              </p>
            ) : (
              <p className="mt-5 text-sm text-slate-400">
                <a href={APP_PATH} className="underline underline-offset-4 hover:text-hud2">Use the web editor without installing</a>
              </p>
            )}
          </div>
          <figure className="hud-panel hud-corners overflow-hidden">
            <img src={SHOTS[0].src} alt={SHOTS[0].alt} width={1440} height={900} className="h-auto w-full" />
            <figcaption className="border-t border-edge px-4 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-slate-400">
              {SHOTS[0].caption}
            </figcaption>
          </figure>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6" aria-labelledby="features-heading">
          <h2 id="features-heading" className="font-display text-sm font-bold uppercase tracking-[0.22em] text-hud2">Manage your flight setup</h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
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
          <h2 id="shots-heading" className="font-display text-sm font-bold uppercase tracking-[0.22em] text-hud2">Inside the Windows app</h2>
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

        <section className="border-y border-edge bg-panel/60" aria-labelledby="browser-heading">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="max-w-2xl">
              <h2 id="browser-heading" className="font-display text-lg font-bold text-slate-200">Working with an exported profile?</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">Open a Star Citizen XML file, keep several named layouts, or merge a shared controller setup in your browser. No installation needed.</p>
            </div>
            <a href={APP_PATH} data-testid="open-web-version" className={textLinkClass}>Open the web editor →</a>
          </div>
        </section>
      </main>

      <footer className="relative z-10 mx-auto max-w-6xl px-4 py-8 text-xs leading-relaxed text-slate-500 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-hud2">Support on Ko-fi</a>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-hud2">Source on GitHub</a>
          <a href={DESKTOP_DOWNLOAD_URL} className="text-slate-400 hover:text-hud2">Download for Windows</a>
        </div>
        <p className="mt-4 max-w-3xl">
          Unofficial fan project. Not affiliated with, endorsed by or sponsored by Cloud Imperium Games or Roberts Space Industries.
          Star Citizen® is a trademark of Cloud Imperium Rights LLC. Hardware names are used only to identify the devices.
        </p>
      </footer>
    </div>
  );
}
