// Device templates: an image of a controller with callouts (input -> anchor point on the image + label position), linked to
// devices by USB vendor/product id, name and button count. Coordinates are fractions (0..1) of the image width/height.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { GP_AXES, GP_BUTTONS, JS_AXES } from './capture';
import { BUILTIN_TEMPLATES } from './builtinTemplates';
import { flagStaleBuild } from './staleBuild';

export type CalloutKind = 'button' | 'hat' | 'axis' | 'encoder' | 'switch' | 'buttons';
export const CALLOUT_KINDS: { kind: CalloutKind; label: string; hint: string }[] = [
  { kind: 'button', label: 'Button', hint: 'one button' },
  { kind: 'hat', label: 'Hat (5-way)', hint: 'up / right / down / left, optional push button' },
  { kind: 'axis', label: 'Axis', hint: 'one axis, or two for a mini-stick (+ optional press button)' },
  { kind: 'encoder', label: 'Encoder pair', hint: 'two buttons: clockwise, counter-clockwise (+ optional push)' },
  { kind: 'switch', label: 'Multi-position switch', hint: 'one button per position' },
  { kind: 'buttons', label: 'Button row', hint: 'several buttons side by side, numbered 1, 2, 3…' },
];
export interface Pt { x: number; y: number }
export interface Callout {
  id: string;
  kind: CalloutKind;
  /** game input names (no js1_ prefix): button: [button3]; hat: [hat1_up, hat1_right, hat1_down, hat1_left, (push)]; axis: [x], [x, y] or [x, y, buttonN] (gamepad buttons such as thumbl also supported);
   * encoder: [cw, ccw] or [cw, ccw, push]; switch: one per position; buttons (row): one per button.
   * '' = not assigned yet (device templates whose button numbers depend on the user's configuration: set them in a copy) */
  inputs: string[];
  /** Optional display names for individual switch positions, in input order. */
  positionLabels?: string[];
  label?: string;
  group?: string;
  /** point on the device the leader line starts from */
  anchor: Pt;
  /** centre of the label box */
  box: Pt;
  /** optional outline of the control on the picture (SVG path, canvas units with the canvas 1000 wide, relative to the anchor):
   * lit up when the control is used */
  region?: string;
  /** optional outline per input (same order as `inputs`, '' = none), e.g. each key of a button row: only the pressed one lights up.
   * `region` (if any) is still used for the customized / conflict tint and the selection outline */
  inputRegions?: string[];
  /** multi-view templates: id of the view (photo) the anchor and label sit on; missing / unknown = the first view */
  view?: string;
}
/**
 * One picture of a multi-view template (e.g. the front and the thumb side of a grip), shown side by side. Callout anchors / label
 * boxes on a view are fractions of that view's canvas (width x height); the picture is drawn centred in it, aspect kept
 * (object-contain), so a view can be wider than its photo to leave room for labels.
 */
export interface TemplateView {
  id: string;
  label: string;
  /** data:image URL (user uploads) or a same-origin built-in photo path (/device-photos/<name>.webp); none = blank */
  image?: string;
  /** canvas size (any unit, only the ratio matters for the layout) */
  width: number;
  height: number;
  /** views with the same `swap` key are alternatives (e.g. interchangeable grips): only one of them shows at a time, the first
   * one by default; pressing a control that sits on another one switches to it (see viewSwap.ts). The key is also the caption
   * of the switcher (e.g. 'Grip') */
  swap?: string;
}
export interface TemplateMatch {
  /** USB vendor / product id, 4 hex digits */
  vendor?: string; product?: string;
  /** part of the device name (case and punctuation ignored) */
  name?: string;
  /** require the name fragment to end at a word boundary (e.g. MT-50CM must not match MT-50CM3) */
  nameBoundary?: boolean;
  /** reject a device name containing this fragment (case and punctuation ignored), e.g. Alpha Prime versus Alpha */
  excludeName?: string;
  /** exact button count: tells apart devices sharing one USB id (e.g. two MOZA bases with 128 and 133 buttons) */
  buttons?: number;
}
/** Hardware family; additional categories may be added without changing matching or picker code. */
export type TemplateCategory = 'stick' | 'throttle' | 'pedals' | 'collective' | 'panel' | 'gamepad' | (string & {});
export interface DeviceTemplate {
  format?: 'sc-mapper-device-template';
  version: 1;
  id: string;
  name: string;
  builtin?: boolean;
  slot: 'js' | 'gp';
  /** data: URL (png / jpeg / webp / svg) or none for a blank canvas (single-view templates; ignored when `views` is set) */
  image?: string;
  /** several pictures side by side (photo templates): when set, `image` is not used and `aspect` is the first view's */
  views?: TemplateView[];
  /** width / height of the canvas */
  aspect: number;
  match: TemplateMatch[];
  callouts: Callout[];
  /** maker, for brand subgroups within the template picker’s device type groups */
  brand?: string;
  /** optional hardware family, used for name-based suggestions (never automatic matching) */
  category?: TemplateCategory;
  /** optional template creator's name or handle (up to 40 characters) */
  author?: string;
  /** short note shown with the template, e.g. how the device numbers its buttons */
  notes?: string;
  /**
   * built-in device templates only: the family base's id. Grip variants sharing the base's USB identity have no match rules;
   * model variants (e.g. VKB STECS) keep their own USB/name rules. Matching uses those rules regardless of variantOf.
   * The pickers group the base and its variants and suggest the whole family for any member's automatic match.
   * Not stored or exported (a user copy is a template of its own).
   */
  variantOf?: string;
  /** built-in device templates: the picture is loaded on demand (see resolveTemplateImage); never stored or exported */
  loadImage?: () => Promise<string>;
  updatedAt?: number;
}
export interface DeviceIdentity {
  name?: string; vendor?: string; productId?: string; buttons?: number; slot?: 'js' | 'gp';
  /** connected device sharing its USB id with others: its place among them (1-based, browser order) and how many there are */
  dup?: { n: number; of: number };
}

export const MAX_IMAGE_BYTES = 2_500_000;
export const MAX_IMAGE_SIDE = 1600;
export const BLANK_ASPECT = 1.6;
/** most views (pages) a template can have; older files had at most 6, so every exported template still imports */
export const MAX_VIEWS = 12;
/** most inputs one callout can have (a button row / multi-position switch: e.g. an ICP keypad, a UFC, an MFD bezel's ~20 push
 * buttons). Part of the template file contract (docs/template-feed.md): a file with a longer callout is rejected on import, never
 * cut. The other kinds keep their natural sizes (hat 5, axis 3 including press, encoder 3, button 1). */
export const MAX_CALLOUT_INPUTS = 32;

export const uid = () => Math.random().toString(36).slice(2, 10);
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);
const hex4 = (s?: string) => (s ? s.replace(/^0x/i, '').toUpperCase().padStart(4, '0').slice(-4) : undefined);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/* ------------------------------------------------------------- inputs */
export const HAT_DIRS = ['up', 'right', 'down', 'left'] as const;
export const hatInputs = (n: number) => HAT_DIRS.map((d) => `hat${n}_${d}`);
const HAT_RE = /^hat(\d)_(up|down|left|right)$/;
const DPAD_RE = /^dpad_(up|down|left|right)$/;
export const isAxisInput = (i: string) => JS_AXES.includes(i) || GP_AXES.includes(i) || i === 'triggerl' || i === 'triggerr';
/** Supported joystick / gamepad button id used by an optional mini-stick press input. */
export const isButtonInput = (i: string) => i.length <= 25 && (/^button[1-9]\d*$/.test(i) || GP_BUTTONS.includes(i));

/** callout kind and inputs for a pressed input */
export function calloutFor(input: string): { kind: CalloutKind; inputs: string[] } {
  const h = HAT_RE.exec(input);
  if (h) return { kind: 'hat', inputs: hatInputs(Number(h[1])) };
  if (DPAD_RE.test(input)) return { kind: 'hat', inputs: HAT_DIRS.map((d) => `dpad_${d}`) };
  if (isAxisInput(input)) {
    const pair = { thumblx: 'thumbly', thumbly: 'thumblx', thumbrx: 'thumbry', thumbry: 'thumbrx' } as Record<string, string>;
    return { kind: 'axis', inputs: pair[input] ? [input.endsWith('x') ? input : pair[input], input.endsWith('x') ? pair[input] : input] : [input] };
  }
  return { kind: 'button', inputs: [input] };
}
/** most positions a Multi-position switch gets in the editor (real rotaries / selectors; same as DCS Mapper). Button rows go to
 * MAX_CALLOUT_INPUTS. The import limit is MAX_CALLOUT_INPUTS for every kind. */
export const MAX_SWITCH_POSITIONS = 8;
/** most inputs the editor lets a callout of this kind have (rows and switches; other kinds have fixed sizes) */
export const editorMaxInputs = (kind: CalloutKind) => (kind === 'switch' ? MAX_SWITCH_POSITIONS : MAX_CALLOUT_INPUTS);
/**
 * Button numbers typed into the editor's "Fill range" box (same syntax as DCS Mapper): comma-separated tokens, each a number or
 * a range: "1-20", descending "42-34" (button42..button34 in that order), "1-9, 12, 15-17". Whitespace around tokens and dashes
 * is ignored ("5 8", a space inside a token, is refused rather than guessed). Writes joystick button inputs (button1..button128),
 * at most `max` (MAX_CALLOUT_INPUTS), at least 2; a number listed twice is kept once. Returns the inputs, or a readable error.
 */
export function parseButtonRange(text: string, max = MAX_CALLOUT_INPUTS, noun = 'buttons'): { inputs: string[] } | { error: string } {
  const s = text.trim();
  if (!s) return { error: 'Type the first and last button number, e.g. 1-20' };
  const nums: number[] = [];
  for (const raw of s.split(',')) {
    const p = raw.trim();
    if (!p) continue; // "1-3,,5" / trailing comma
    const m = /^(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?$/.exec(p);
    if (!m) return { error: `“${p}” is not a button number or range (e.g. 1-20, 42-34, 1-9, 12)` };
    const a = Number(m[1]), b = m[2] === undefined ? a : Number(m[2]);
    if (a < 1 || b < 1 || a > 128 || b > 128) return { error: `“${p}”: button numbers go from 1 to 128` };
    const n = Math.abs(b - a) + 1;
    for (let k = 0; k < n; k++) nums.push(a <= b ? a + k : a - k);
  }
  const uniq = [...new Set(nums)];
  if (uniq.length > max) return { error: `At most ${max} ${noun} per callout (${s} is ${uniq.length})` };
  if (uniq.length < 2) return { error: `Needs at least 2 ${noun} (use a Button callout for one)` };
  return { inputs: uniq.map((n) => `button${n}`) };
}
/** inputs of a callout that have no number yet ('') */
export const unassignedCount = (c: Pick<Callout, 'inputs'>) => c.inputs.filter((i) => !i).length;
/** highest button number a template uses (0 = none): above 32, Chromium browsers cannot show them */
export const maxButton = (t: Pick<DeviceTemplate, 'callouts'>) => Math.max(0, ...t.callouts.flatMap((c) => c.inputs.map((i) => Number(/^button(\d+)$/.exec(i)?.[1] ?? 0))));

/** inputs a callout should have when its kind changes (keeps what still fits) */
export function inputsForKind(kind: CalloutKind, prev: string[], slot: 'js' | 'gp', used: Set<string>): string[] {
  const btns = prev.filter((i) => !isAxisInput(i) && !HAT_RE.test(i));
  const nextBtn = () => nextFreeButton(slot, used, btns);
  if (kind === 'button') return [btns[0] ?? nextBtn()];
  if (kind === 'hat') {
    const h = prev.map((i) => HAT_RE.exec(i)).find(Boolean);
    if (slot === 'gp') return HAT_DIRS.map((d) => `dpad_${d}`);
    return hatInputs(h ? Number(h[1]) : nextFreeHat(used));
  }
  if (kind === 'axis') return [prev.find(isAxisInput) ?? (slot === 'gp' ? 'thumblx' : JS_AXES.find((a) => !used.has(a)) ?? 'x')];
  if (kind === 'encoder') { const a = btns[0] ?? nextBtn(); const b = btns[1] ?? nextFreeButton(slot, used, [a]); return btns[2] ? [a, b, btns[2]] : [a, b]; }
  const a = btns[0] ?? nextBtn(); const b = btns[1] ?? nextFreeButton(slot, used, [a]); const c = btns[2] ?? nextFreeButton(slot, used, [a, b]);
  return btns.length > 3 ? btns.slice(0, editorMaxInputs(kind)) : [a, b, c];
}
export function nextFreeButton(slot: 'js' | 'gp', used: Set<string>, also: string[] = []): string {
  if (slot === 'gp') return GP_BUTTONS.find((b) => !used.has(b) && !also.includes(b)) ?? GP_BUTTONS[0];
  for (let n = 1; n <= 128; n++) { const b = `button${n}`; if (!used.has(b) && !also.includes(b)) return b; }
  return 'button1';
}
const nextFreeHat = (used: Set<string>) => { for (let n = 1; n <= 4; n++) if (!used.has(`hat${n}_up`)) return n; return 1; };
export const usedInputs = (t: Pick<DeviceTemplate, 'callouts'>) => new Set(t.callouts.flatMap((c) => c.inputs));

const AXIS_SHORT: Record<string, string> = { x: 'X', y: 'Y', z: 'Z', rotx: 'RX', roty: 'RY', rotz: 'RZ', slider1: 'S1', slider2: 'S2', thumblx: 'LX', thumbly: 'LY', thumbrx: 'RX', thumbry: 'RY', triggerl: 'LT', triggerr: 'RT' };
const ARROW: Record<string, string> = { up: '↑', right: '→', down: '↓', left: '←' };
/** compact name for an input: button12 -> 12, hat1_up -> H1↑, rotz -> RZ ('' = not assigned: ?) */
export function shortInput(i: string): string {
  if (!i) return '?';
  let m = /^button(\d+)$/.exec(i);
  if (m) return m[1];
  m = HAT_RE.exec(i);
  if (m) return `H${m[1]}${ARROW[m[2]]}`;
  m = DPAD_RE.exec(i);
  if (m) return `D${ARROW[m[1]]}`;
  return AXIS_SHORT[i] ?? i;
}
/** callout title: its label, else its inputs ("B3", "H1", "X/Y", "B5/B6") */
export function calloutTitle(c: Callout): string {
  if (c.label) return c.label;
  if (c.kind === 'hat') { const m = HAT_RE.exec(c.inputs[0] ?? ''); return m ? `Hat ${m[1]}` : DPAD_RE.test(c.inputs[0] ?? '') ? 'D-pad' : 'Hat'; }
  if (c.kind === 'axis') return c.inputs.slice(0, 2).map(shortInput).join('/');
  return c.inputs.map((i) => (/^button\d+$/.test(i) ? `B${shortInput(i)}` : shortInput(i))).join('/');
}
/** role of each input of a callout, for display */
export function inputRole(c: Callout, idx: number): string {
  const named = c.positionLabels?.[idx];
  if (named) return named;
  if (c.kind === 'axis' && idx === 2) return 'Press';
  if (c.kind === 'hat') return idx < 4 ? ARROW[HAT_DIRS[idx]] : '●';
  if (c.kind === 'encoder') return idx === 0 ? '⟳' : idx === 1 ? '⟲' : '●';
  if (c.kind === 'switch') return `P${idx + 1}`;
  if (c.kind === 'buttons') return `${idx + 1}`;
  return '';
}

/* ------------------------------------------------------------- matching */
/** how well a template's match rules fit a device: 0 = no match. USB id +10, name +5, exact button count +3. */
export function matchScore(t: Pick<DeviceTemplate, 'match' | 'slot'>, d: DeviceIdentity): number {
  if (d.slot && t.slot !== d.slot) return 0;
  let best = 0;
  for (const m of t.match) {
    const excluded = norm(m.excludeName ?? '');
    if (excluded && norm(d.name ?? '').includes(excluded)) continue;
    let s = 0, any = false, ok = true;
    if (m.vendor || m.product) {
      any = true;
      if ((!m.vendor || hex4(m.vendor) === hex4(d.vendor)) && (!m.product || hex4(m.product) === hex4(d.productId))) s += 10; else ok = false;
    }
    if (m.name) {
      any = true;
      const a = norm(m.name), b = norm(d.name ?? '');
      const matches = m.nameBoundary
        ? new RegExp(`${a.split('').join('[^a-z0-9]*')}(?![a-z0-9])`, 'i').test(d.name ?? '')
        : b.includes(a);
      if (a && matches) s += 5; else ok = false;
    }
    if (m.buttons) {
      any = true;
      if (d.buttons === m.buttons) s += 3; else ok = false;
    }
    if (any && ok && s > best) best = s;
  }
  return best;
}
/** built-in templates that were removed, and the built-in that replaces each one wherever a saved pick still names it */
export const RETIRED_BUILTINS: Readonly<Record<string, string>> = { 'builtin-stick-classic': 'builtin-stick', 'builtin-throttle-classic': 'builtin-throttle' };
/** saved per-device template picks with retired built-in ids replaced; `changed` tells whether anything was rewritten */
export function migratePicks(p: unknown): { picks: Record<string, string>; changed: boolean } {
  const picks: Record<string, string> = {};
  let changed = !p || typeof p !== 'object' || Array.isArray(p);
  if (!changed) for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
    if (typeof v !== 'string' || !v) { changed = true; continue; }
    picks[k] = RETIRED_BUILTINS[v] ?? v;
    if (picks[k] !== v) changed = true;
  }
  return { picks, changed };
}
/**
 * Identical devices told apart by their order: a MOZA flight base reports the throttle plugged into it as a second device with the
 * base's own USB id, so with two (or more) of them the last is the stick and the others the throttle: AB6 -> MTQ, AB9 -> MTP (a
 * guess; the user's pick for the device overrides it). `last` = template for the last one (none: the usual matching).
 */
export const DUP_ORDER_GUESSES: readonly { vendor: string; product: string; label: string; last?: string; rest: string }[] = [
  { vendor: '346E', product: '1002', label: 'MOZA AB6 bases', last: 'builtin-moza-ab6', rest: 'builtin-moza-mtq' },
  { vendor: '346E', product: '1000', label: 'MOZA AB9 bases', rest: 'builtin-moza-mtp' },
];
/** the template guessed from a device's place among identical devices (DUP_ORDER_GUESSES), if any applies and is in `all` */
export function dupOrderGuess(all: DeviceTemplate[], d: DeviceIdentity): DeviceTemplate | undefined {
  if (!d.dup || d.dup.of < 2 || d.dup.n < 1) return undefined;
  const g = DUP_ORDER_GUESSES.find((x) => x.vendor === hex4(d.vendor) && x.product === hex4(d.productId));
  const id = g && (d.dup.n === d.dup.of ? g.last : g.rest); // the browser lists the throttle(s) first, the stick base last
  return id ? all.find((t) => t.id === id && (!d.slot || t.slot === d.slot)) : undefined;
}
/** generic built-in fallback for a device */
export function fallbackTemplate(d: DeviceIdentity, list: DeviceTemplate[] = BUILTIN_TEMPLATES): DeviceTemplate {
  const id = d.slot === 'gp' ? 'builtin-gamepad' : /throttle|twcs|tqs|quadrant|bravo|cm3|stecs|\bthr\b/i.test(d.name ?? '') ? 'builtin-throttle' : 'builtin-stick';
  return list.find((t) => t.id === id) ?? list[0];
}
/**
 * Template for a device: the user's pick for it, else the best-matching template (user templates win ties over built-ins), else
 * a generic built-in. Identical devices (DUP_ORDER_GUESSES): the guess from their place beats matching, except a user template
 * linked by the exact button count (the one match rule that tells them apart).
 */
export function pickTemplate(all: DeviceTemplate[], d: DeviceIdentity, chosenId?: string): { template: DeviceTemplate; how: 'chosen' | 'guessed' | 'matched' | 'fallback'; score: number } {
  const id = chosenId ? RETIRED_BUILTINS[chosenId] ?? chosenId : undefined;
  const chosen = id ? all.find((t) => t.id === id) : undefined;
  if (chosen) return { template: chosen, how: 'chosen', score: matchScore(chosen, d) };
  let best: DeviceTemplate | undefined, bs = 0;
  for (const t of all) {
    const s = matchScore(t, d) + (t.builtin ? 0 : 0.5);
    if (matchScore(t, d) > 0 && s > bs) { best = t; bs = s; }
  }
  const guess = dupOrderGuess(all, d);
  const byButtons = !!best && !best.builtin && best.match.some((m) => m.buttons && matchScore({ ...best!, match: [m] }, d) > 0);
  if (guess && !byButtons) return { template: guess, how: 'guessed', score: matchScore(guess, d) };
  if (best) return { template: best, how: 'matched', score: Math.floor(bs) };
  return { template: fallbackTemplate(d, all.filter((t) => t.builtin).length ? all.filter((t) => t.builtin) : BUILTIN_TEMPLATES), how: 'fallback', score: 0 };
}
/** key under which the user's template pick for a device is remembered: USB id + button count (or name) + game slot, and the
 * place among identical devices (so the stick and the throttle reported by one MOZA base keep their own picks) */
export const identityKey = (d: DeviceIdentity) =>
  `${d.slot ?? 'js'}|${d.vendor && d.productId ? `${hex4(d.vendor)}:${hex4(d.productId)}` : norm(d.name ?? '')}|${d.buttons ?? ''}${d.dup && d.dup.of > 1 ? `#${d.dup.n}` : ''}`;

/** match rule for "link this template to that device" (button count only when it matters or is known) */
export const matchFor = (d: DeviceIdentity, withButtons: boolean): TemplateMatch => ({
  ...(d.vendor && d.productId ? { vendor: hex4(d.vendor), product: hex4(d.productId) } : d.name ? { name: d.name } : {}),
  ...(withButtons && d.buttons ? { buttons: d.buttons } : {}),
});

/* ------------------------------------------------------------- views */
/** id of the implicit single view of a template without `views` */
export const MAIN_VIEW = 'main';
/** the views of a template: its `views`, or one implicit view made of `image` + `aspect` (classic single-picture templates) */
export function templateViews(t: Pick<DeviceTemplate, 'views' | 'image' | 'aspect'>): TemplateView[] {
  if (t.views?.length) return t.views;
  return [{ id: MAIN_VIEW, label: '', ...(t.image ? { image: t.image } : {}), width: 1000 * (t.aspect || BLANK_ASPECT), height: 1000 }];
}
/** id of the view a callout sits on (its `view` when the template has it, else the first view) */
export function calloutView(t: Pick<DeviceTemplate, 'views' | 'image' | 'aspect'>, c: Pick<Callout, 'view'>): string {
  const vs = templateViews(t);
  return c.view && vs.some((v) => v.id === c.view) ? c.view : vs[0].id;
}
/** a single-picture template showing one view of `t` (that view's picture, shape and callouts only), for rendering / editing */
export type TemplatePicture = Pick<DeviceTemplate, "id" | "name" | "image" | "aspect" | "views" | "builtin" | "callouts">;
export function viewTemplate<T extends TemplatePicture>(t: T, viewId: string): T {
  if (!t.views?.length) return t;
  const v = t.views.find((x) => x.id === viewId) ?? t.views[0];
  return { ...t, image: v.image, aspect: v.width / v.height, callouts: t.callouts.filter((c) => calloutView(t, c) === v.id) };
}
/** same-origin path of a built-in device photo (public/device-photos) */
export const BUILTIN_PHOTO_RE = /^\/device-photos\/[a-z0-9][a-z0-9-]{0,80}\.(webp|png|jpe?g)$/;
/** a picture reference a template may hold: an embedded data:image URL, or a built-in photo path (never a remote URL) */
export const isSafeImage = (s: unknown): s is string => typeof s === 'string' && (/^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(s) || BUILTIN_PHOTO_RE.test(s));
/** URL to load a template picture from: built-in photo paths follow the app's base path (deployments under a sub-path) */
export function imageSrc(s: string): string {
  if (!BUILTIN_PHOTO_RE.test(s)) return s;
  const base = ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/').replace(/\/$/, '');
  return `${base}${s}`;
}
const VIEW_ID_RE = /^[A-Za-z0-9_-]{1,24}$/;
const SWAP_RE = /^[A-Za-z0-9 _-]{1,24}$/;

/* ------------------------------------------------------------- JSON */
export const TEMPLATE_FILE_FORMAT = 'sc-mapper-device-templates';
/** a template as written into a file (template export, shared controller files): no built-in flag, no lazy picture loader */
export const templateForFile = ({ builtin: _b, loadImage: _l, ...t }: DeviceTemplate): DeviceTemplate => ({ ...t, format: 'sc-mapper-device-template' });
export function exportTemplates(list: DeviceTemplate[]): string {
  return JSON.stringify({ format: TEMPLATE_FILE_FORMAT, version: 1, templates: list.map(templateForFile) }, null, 1);
}
const KINDS = new Set(CALLOUT_KINDS.map((k) => k.kind));
/** longest callout label an imported template keeps (the built-ins' longest is 65: CarrierAce PTO 2 “SELECT JETT (…)”) */
export const CALLOUT_LABEL_MAX = 80;
const INPUT_RE = /^[a-z][a-z0-9_]{0,24}$/;
/** an SVG path made of plain commands and numbers only (no references, no markup) */
export const REGION_RE = /^[MLHVCSQTAZmlhvcsqtaz0-9.,\s-]{1,6000}$/;
/** per-input outlines: kept only when every entry is '' or a valid path and there is one per input at most */
function cleanInputRegions(v: unknown, n: number): { inputRegions?: string[] } {
  if (!Array.isArray(v) || !v.length || v.length > Math.min(n, MAX_CALLOUT_INPUTS)) return {};
  if (!v.every((x) => x === '' || (typeof x === 'string' && REGION_RE.test(x)))) return {};
  return v.some((x) => x) ? { inputRegions: v as string[] } : {};
}
/** validate and sanitize one template object read from a file (throws a readable error) */
export function cleanTemplate(o: unknown, i = 0): DeviceTemplate {
  if (!o || typeof o !== 'object') throw new Error(`Template ${i + 1} is not an object`);
  const t = o as Record<string, unknown>;
  if (typeof t.name !== 'string' || !t.name.trim()) throw new Error(`Template ${i + 1} has no name`);
  if (!Array.isArray(t.callouts)) throw new Error(`Template “${t.name}” has no callouts list`);
  const cleanImage = (v: unknown, what: string): string | undefined => {
    if (v === undefined || v === null || v === '') return undefined;
    if (!isSafeImage(v)) throw new Error(`Template “${t.name}”: ${what} must be an embedded data:image URL`);
    if (v.length > MAX_IMAGE_BYTES * 1.4) throw new Error(`Template “${t.name}”: ${what} is too large (max ${(MAX_IMAGE_BYTES / 1e6).toFixed(1)} MB)`);
    return v;
  };
  // multi-view templates: up to MAX_VIEWS pictures (pages), each with a unique id, a label and a canvas size
  let views: TemplateView[] | undefined;
  if (Array.isArray(t.views) && t.views.length) {
    const ids = new Set<string>();
    views = t.views.slice(0, MAX_VIEWS).map((x, k) => {
      const q = (x ?? {}) as Record<string, unknown>;
      let id = typeof q.id === 'string' && VIEW_ID_RE.test(q.id) ? q.id : `v${k + 1}`;
      while (ids.has(id)) id = `${id.slice(0, 20)}-${k + 1}`;
      ids.add(id);
      const w = Number(q.width), h = Number(q.height);
      const okW = Number.isFinite(w) && w > 0 && w < 100000, okH = Number.isFinite(h) && h > 0 && h < 100000;
      const [vw, vh] = okW && okH && w / h > 0.2 && w / h < 5 ? [w, h] : [1000 * BLANK_ASPECT, 1000];
      const image = cleanImage(q.image, `the image of view ${k + 1}`);
      const swap = typeof q.swap === 'string' && SWAP_RE.test(q.swap.trim()) ? q.swap.trim() : undefined;
      return { id, label: typeof q.label === 'string' ? q.label.trim().slice(0, 40) : '', ...(image ? { image } : {}), width: vw, height: vh, ...(swap ? { swap } : {}) };
    });
  }
  const image = views ? undefined : cleanImage(t.image, 'the image');
  const aspect = views ? views[0].width / views[0].height : Number(t.aspect);
  const pt = (p: unknown): Pt => { const q = (p ?? {}) as Record<string, unknown>; return { x: clamp01(Number(q.x)), y: clamp01(Number(q.y)) }; };
  const callouts: Callout[] = (t.callouts as unknown[]).slice(0, 400).map((c, j) => {
    const q = (c ?? {}) as Record<string, unknown>;
    const kind = KINDS.has(q.kind as CalloutKind) ? (q.kind as CalloutKind) : 'button';
    // '' keeps the place of an input that is not assigned yet (device templates with user-configured numbering)
    // more than MAX_CALLOUT_INPUTS: the file is invalid (cutting it would silently drop buttons of the row)
    if (Array.isArray(q.inputs) && q.inputs.length > MAX_CALLOUT_INPUTS) {
      throw new Error(`Template “${t.name}”: callout ${j + 1}${typeof q.label === 'string' && q.label.trim() ? ` (${q.label.trim().slice(0, 40)})` : ''} has ${q.inputs.length} inputs; a callout can have at most ${MAX_CALLOUT_INPUTS}`);
    }
    // Check the original positions before sanitizing: an invalid press must never be silently removed or shifted.
    if (kind === 'axis' && Array.isArray(q.inputs) && q.inputs.length > 1) {
      const rawInputs = q.inputs, axes = rawInputs.slice(0, 2);
      if (rawInputs.length > 3 || !axes.every((x) => typeof x === 'string' && (isAxisInput(x) || (rawInputs.length === 2 && x === ''))) ||
          (rawInputs.length === 3 && (typeof rawInputs[2] !== 'string' || !isButtonInput(rawInputs[2])))) {
        throw new Error(`Template “${t.name}”: callout ${j + 1}: an axis callout needs one or two axes; an optional third input must be a button input after two axes`);
      }
    }
    const inputs = Array.isArray(q.inputs) ? q.inputs.filter((x): x is string => typeof x === 'string' && (x === '' || INPUT_RE.test(x))) : [];
    const positionLabels = Array.isArray(q.positionLabels)
      ? q.positionLabels.slice(0, inputs.length).map((label) => typeof label === "string" ? label.trim().slice(0, 40) : "")
      : [];
    if (!inputs.length) throw new Error(`Template “${t.name}”: callout ${j + 1} has no valid input`);
    return {
      id: typeof q.id === 'string' && q.id ? q.id.slice(0, 40) : uid(), kind, inputs,
      ...(positionLabels.some(Boolean) ? { positionLabels } : {}),
      ...(typeof q.label === 'string' && q.label.trim() ? { label: q.label.trim().slice(0, CALLOUT_LABEL_MAX) } : {}),
      ...(typeof q.group === 'string' && q.group.trim() ? { group: q.group.trim().slice(0, 40) } : {}),
      anchor: pt(q.anchor), box: pt(q.box ?? q.anchor),
      ...(typeof q.region === 'string' && REGION_RE.test(q.region) ? { region: q.region } : {}),
      ...cleanInputRegions(q.inputRegions, inputs.length),
      ...(views && typeof q.view === 'string' && views.some((v) => v.id === q.view) ? { view: q.view } : {}),
    };
  });
  const match: TemplateMatch[] = (Array.isArray(t.match) ? t.match : []).slice(0, 20).map((m) => {
    const q = (m ?? {}) as Record<string, unknown>;
    const v = typeof q.vendor === 'string' && /^(0x)?[0-9a-f]{1,4}$/i.test(q.vendor) ? hex4(q.vendor) : undefined;
    const p = typeof q.product === 'string' && /^(0x)?[0-9a-f]{1,4}$/i.test(q.product) ? hex4(q.product) : undefined;
    const b = Number(q.buttons);
    return { ...(v ? { vendor: v } : {}), ...(p ? { product: p } : {}), ...(typeof q.name === 'string' && q.name.trim() ? { name: q.name.trim().slice(0, 80), ...(q.nameBoundary === true ? { nameBoundary: true } : {}) } : {}), ...(typeof q.excludeName === 'string' && q.excludeName.trim() ? { excludeName: q.excludeName.trim().slice(0, 80) } : {}), ...(Number.isInteger(b) && b > 0 && b < 1000 ? { buttons: b } : {}) };
  }).filter((m) => Object.keys(m).length);
  return {
    version: 1, id: typeof t.id === 'string' && t.id && !t.id.startsWith('builtin-') ? t.id.slice(0, 40) : uid(), name: t.name.trim().slice(0, 80),
    slot: t.slot === 'gp' ? 'gp' : 'js', ...(image ? { image } : {}), ...(views ? { views } : {}), aspect: Number.isFinite(aspect) && aspect > 0.2 && aspect < 5 ? aspect : BLANK_ASPECT,
    match, callouts, updatedAt: Number(t.updatedAt) || Date.now(),
    ...(typeof t.brand === 'string' && t.brand.trim() ? { brand: t.brand.trim().slice(0, 40) } : {}),
    ...(typeof t.category === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(t.category) ? { category: t.category } : {}),
    ...(typeof t.author === 'string' && t.author.trim() ? { author: t.author.trim().slice(0, 40) } : {}),
    ...(typeof t.notes === 'string' && t.notes.trim() ? { notes: t.notes.trim().slice(0, 400) } : {}),
  };
}
/** parse a template file: {format, templates:[...]}, a bare template or an array of templates */
export function parseTemplates(text: string): DeviceTemplate[] {
  let o: unknown;
  try { o = JSON.parse(text); } catch { throw new Error('Not a JSON file'); }
  const list = Array.isArray(o) ? o : o && typeof o === 'object' && Array.isArray((o as { templates?: unknown }).templates) ? (o as { templates: unknown[] }).templates : [o];
  if (!list.length) throw new Error('No templates in this file');
  return list.slice(0, 50).map(cleanTemplate);
}

/* ------------------------------------------------------------- images */
/** size to scale an image down to so its longest side is at most `max` */
export function fitWithin(w: number, h: number, max = MAX_IMAGE_SIDE): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
/** approximate decoded size in bytes of a base64 data URL */
export const dataUrlBytes = (u: string) => { const i = u.indexOf(','); return i < 0 ? u.length : u.startsWith('data:', 0) && u.slice(0, i).includes(';base64') ? Math.floor(((u.length - i - 1) * 3) / 4) : u.length - i - 1; };

/** read an uploaded image, scale it down (max 1600 px) and re-encode it (WebP, else JPEG/PNG) until it fits MAX_IMAGE_BYTES */
export async function loadImageFile(file: File): Promise<{ dataUrl: string; w: number; h: number }> {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file (PNG, JPEG, WebP, SVG)');
  const src = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Could not read the file')); r.readAsDataURL(file); });
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('The browser could not decode this image')); i.src = src; });
  const w0 = img.naturalWidth || 1000, h0 = img.naturalHeight || 625;
  if (file.type === 'image/svg+xml' && src.length <= MAX_IMAGE_BYTES) return { dataUrl: src, w: w0, h: h0 };
  let side = Math.min(MAX_IMAGE_SIDE, Math.max(w0, h0));
  for (let attempt = 0; attempt < 6; attempt++) {
    const { w, h } = fitWithin(w0, h0, side);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    let url = c.toDataURL('image/webp', 0.85);
    if (!url.startsWith('data:image/webp')) { url = c.toDataURL('image/png'); if (dataUrlBytes(url) > MAX_IMAGE_BYTES) url = c.toDataURL('image/jpeg', 0.85); }
    if (dataUrlBytes(url) <= MAX_IMAGE_BYTES) return { dataUrl: url, w, h };
    side = Math.round(side * 0.75);
  }
  throw new Error('This image is too large even after shrinking it');
}

/* ------------------------------------------------------------- storage */
const DB = 'sc-mapper-templates', STORE = 'templates', LS = 'sc-mapper:templates', PICKS = 'sc-mapper:template-picks';
function openDb(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
}
async function dbAll(): Promise<DeviceTemplate[]> {
  const db = await openDb();
  if (!db) { try { return JSON.parse(localStorage.getItem(LS) ?? '[]'); } catch { return []; } }
  return new Promise((res) => { const q = db.transaction(STORE).objectStore(STORE).getAll(); q.onsuccess = () => res(q.result as DeviceTemplate[]); q.onerror = () => res([]); });
}
async function dbWrite(fn: (s: IDBObjectStore) => void, fallback: (l: DeviceTemplate[]) => DeviceTemplate[]): Promise<void> {
  const db = await openDb();
  if (!db) {
    let l: DeviceTemplate[] = [];
    try { l = JSON.parse(localStorage.getItem(LS) ?? '[]'); } catch { /* empty */ }
    localStorage.setItem(LS, JSON.stringify(fallback(l)));
    return;
  }
  await new Promise<void>((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); fn(tx.objectStore(STORE)); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error ?? new Error('Could not save the template')); });
}
/** the user's template pick per device; picks of removed built-ins (the classic stick/throttle) are moved to their replacement and saved */
export function loadPicks(): Record<string, string> {
  let raw: string | null = null;
  try { raw = localStorage.getItem(PICKS); } catch { return {}; }
  if (raw == null) return {};
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { parsed = {}; }
  const { picks, changed } = migratePicks(parsed);
  if (changed) try { localStorage.setItem(PICKS, JSON.stringify(picks)); } catch { /* ignore */ }
  return picks;
}

/** template picker groups: the user's own templates first, then the generic built-ins, then the device templates by brand (A-Z) */
export function templateGroups(list: DeviceTemplate[]): { label: string; templates: DeviceTemplate[] }[] {
  const user = list.filter((t) => !t.builtin), generic = list.filter((t) => t.builtin && !t.brand);
  const brands = [...new Set(list.filter((t) => t.builtin && t.brand).map((t) => t.brand!))].sort((a, b) => a.localeCompare(b));
  return [
    ...(user.length ? [{ label: 'Your templates', templates: user }] : []),
    ...(generic.length ? [{ label: 'Generic (built-in)', templates: generic }] : []),
    ...brands.map((brand) => ({ label: brand, templates: list.filter((t) => t.builtin && t.brand === brand).sort((a, b) => a.name.localeCompare(b.name)) })),
  ];
}

/**
 * family variants for the template pickers: when `t` (usually the slot's automatic template) is a built-in with variants, or is a
 * variant itself, the base first and then its variants (built-ins only, A-Z); otherwise none
 */
/** picker group of a base's grip variants (see templateVariants) */
export const GRIPS_GROUP = 'Grips for this base (pick yours)';
export function templateVariants(list: DeviceTemplate[], t: DeviceTemplate | undefined): DeviceTemplate[] {
  if (!t?.builtin) return [];
  const baseId = t.variantOf ?? t.id;
  const base = list.find((x) => x.id === baseId && x.builtin);
  const vs = list.filter((x) => x.builtin && x.variantOf === baseId).sort((a, b) => a.name.localeCompare(b.name));
  return base && vs.length ? [base, ...vs] : [];
}

/** pictures of built-in device templates, loaded on demand (each its own chunk) */
const imageCache = new Map<string, string>();
/** the template with its picture: built-in device templates load theirs on first use */
export async function resolveTemplateImage(t: DeviceTemplate): Promise<DeviceTemplate> {
  if (t.image || !t.loadImage) return t;
  let img = imageCache.get(t.id);
  if (!img) { img = await t.loadImage(); imageCache.set(t.id, img); }
  return { ...t, image: img };
}
/** `t` with its picture once loaded (right away when it is already cached) */
export function useTemplateImage(t: DeviceTemplate): DeviceTemplate {
  const cached = !t.image && t.loadImage ? imageCache.get(t.id) : undefined;
  const [img, setImg] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (t.image || !t.loadImage || imageCache.has(t.id)) return;
    let on = true;
    void resolveTemplateImage(t).then((r) => { if (on && r.image) setImg({ id: t.id, url: r.image }); }, () => {});
    return () => { on = false; };
  }, [t]);
  const url = t.image || !t.loadImage ? undefined : cached ?? (img?.id === t.id ? img.url : undefined);
  return useMemo(() => (url ? { ...t, image: url } : t), [t, url]);
}

/** device-specific built-in templates: a separate chunk (metadata and callout layout only; each picture loads on demand) */
export function createDeviceTemplatesLoader(importer: () => Promise<{ DEVICE_TEMPLATES: DeviceTemplate[] }>, { retryDelayMs = 250 } = {}) {
  let cached: Promise<DeviceTemplate[]> | null = null;
  return () => (cached ??= (async () => {
    try { return (await importer()).DEVICE_TEMPLATES; } catch {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      return (await importer()).DEVICE_TEMPLATES;
    }
  })().catch((error: unknown) => { cached = null; flagStaleBuild(); throw error; }));
}
export const loadDeviceTemplates = createDeviceTemplatesLoader(() => import('./deviceTemplates'));

/** user templates (IndexedDB, localStorage fallback) plus the built-ins, and the user's template pick per device */
export function useTemplates() {
  const [user, setUser] = useState<DeviceTemplate[]>([]);
  const [devices, setDevices] = useState<DeviceTemplate[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { let on = true; void loadDeviceTemplates().then((l) => { if (on) setDevices(l); }, () => {}); return () => { on = false; }; }, []);
  const [picks, setPicks] = useState<Record<string, string>>(() => loadPicks());
  useEffect(() => { let on = true; dbAll().then((l) => { if (on) { setUser(l.sort((a, b) => a.name.localeCompare(b.name))); setLoaded(true); } }); return () => { on = false; }; }, []);
  const save = useCallback(async (t: DeviceTemplate) => {
    const v = { ...t, builtin: undefined, loadImage: undefined, updatedAt: Date.now() };
    delete v.builtin; delete v.loadImage;
    await dbWrite((s) => s.put(v), (l) => [...l.filter((x) => x.id !== v.id), v]);
    setUser((l) => [...l.filter((x) => x.id !== v.id), v].sort((a, b) => a.name.localeCompare(b.name)));
    return v;
  }, []);
  const remove = useCallback(async (id: string) => {
    await dbWrite((s) => s.delete(id), (l) => l.filter((x) => x.id !== id));
    setUser((l) => l.filter((x) => x.id !== id));
  }, []);
  const pick = useCallback((key: string, id: string | null) => setPicks((p) => {
    const n = { ...p };
    if (id) n[key] = id; else delete n[key];
    localStorage.setItem(PICKS, JSON.stringify(n));
    return n;
  }), []);
  return { templates: [...user, ...BUILTIN_TEMPLATES, ...devices], user, loaded, save, remove, picks, pick };
}

/** a fresh template (blank canvas unless an image is given) */
export const newTemplate = (slot: 'js' | 'gp', name = 'My device'): DeviceTemplate => ({ version: 1, id: uid(), name, slot, aspect: BLANK_ASPECT, match: [], callouts: [] });
/** A blank template for this device only; linking a different device later is an explicit editor action. */
export const newTemplateForDevice = (d: DeviceIdentity): DeviceTemplate => ({
  ...newTemplate(d.slot ?? 'js', d.name ?? 'My device'),
  match: d.name || (d.vendor && d.productId) ? [matchFor(d, !!d.dup)] : [],
});
/** an editable copy of a template (built-ins are read-only); keeps its source's match rules, never the selected device's */
export const cloneTemplate = (t: DeviceTemplate, name = `${t.name} (copy)`): DeviceTemplate => {
  const { variantOf: _variant, ...rest } = t; // a copy is a template of its own, outside the built-in family
  return { ...structuredClone({ ...rest, builtin: undefined, loadImage: undefined }), id: uid(), name, builtin: undefined, loadImage: undefined };
};
// (a copy keeps `brand`, `author` and `notes`: user templates are always listed under “Your templates”)

/** where the label for a new callout goes: free slots down the left and right edges, nearest side first */
export function freeBoxSpot(t: Pick<DeviceTemplate, 'callouts'>, anchor: Pt): Pt {
  const xs = anchor.x < 0.5 ? [0.1, 0.9] : [0.9, 0.1];
  for (const x of xs) for (let k = 0; k < 9; k++) {
    const y = 0.07 + k * 0.107;
    if (!t.callouts.some((c) => Math.abs(c.box.x - x) < 0.12 && Math.abs(c.box.y - y) < 0.09)) return { x, y };
  }
  return { x: clamp01(anchor.x + 0.12), y: clamp01(anchor.y - 0.08) };
}

/* ------------------------------------------------------------- live state */
/**
 * Inputs currently active on a device: held buttons, hats pushed (diagonals light both directions), axes moved away from where
 * they rest (by more than `axisDelta`), and every axis value by game name.
 */
export function liveInputs(kind: 'js' | 'gp', state: { buttons: boolean[]; axes: number[] }, rest: number[], axisDelta = 0.2): { active: Set<string>; values: Record<string, number> } {
  const active = new Set<string>();
  const values: Record<string, number> = {};
  state.buttons.forEach((p, i) => { if (p) active.add(kind === 'gp' ? GP_BUTTONS[i] ?? `button${i + 1}` : `button${i + 1}`); });
  if (kind === 'gp') {
    state.axes.forEach((v, i) => {
      const n = GP_AXES[i];
      if (!n) return;
      values[n] = v;
      if (Math.abs(v - (rest[i] ?? 0)) > axisDelta) active.add(n);
    });
    return { active, values };
  }
  let hat = 0;
  state.axes.forEach((v, i) => {
    const r = rest[i] ?? 0;
    if (Math.abs(r) > 1.05) {
      hat++;
      if (Math.abs(v) <= 1.05) {
        const k = Math.max(0, Math.min(7, Math.round(((v + 1) / 2) * 7)));
        const d = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'][k];
        for (const part of d.split('-')) active.add(`hat${hat}_${part}`);
      }
      return;
    }
    const n = JS_AXES[i]; // same index-based names as capture
    if (!n) return;
    values[n] = v;
    if (Math.abs(v - r) > axisDelta) active.add(n);
  });
  return { active, values };
}

/* ------------------------------------------------------------- bindings */
const DERIVED: Record<string, string[]> = {
  thumblx: ['thumbl_left', 'thumbl_right'], thumbly: ['thumbl_up', 'thumbl_down'], thumbrx: ['thumbr_left', 'thumbr_right'], thumbry: ['thumbr_up', 'thumbr_down'],
  triggerl_btn: ['triggerl', 'triggerl_r_btn'], triggerr_btn: ['triggerr'],
};
/** inputs whose bindings show on a callout: its own plus directions of a gamepad stick / analog trigger */
export const coveredInputs = (c: Pick<Callout, 'inputs'>) => [...c.inputs.filter(Boolean), ...c.inputs.flatMap((i) => DERIVED[i] ?? [])];
/** the physical input a binding fires on (last non-modifier token) and what has to be held with it */
export function splitCombo(input: string): { main: string; prefix: string } {
  const t = input.toLowerCase().split('+').map((x) => x.trim()).filter(Boolean);
  const mods = t.filter((x) => /^(l|r)(alt|ctrl|shift)$/.test(x));
  const rest = t.filter((x) => !mods.includes(x));
  const main = rest[rest.length - 1] ?? t[t.length - 1] ?? '';
  return { main, prefix: [...mods, ...rest.slice(0, -1)].join('+') };
}
