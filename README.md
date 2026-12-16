<div align="center">

# Star Controls

**Find a binding, tune a stick, and export to Star Citizen from the cockpit.**

[![Open the app](https://img.shields.io/badge/Get_Star_Controls-starcontrols.app-4fd8ff?style=for-the-badge)](https://starcontrols.app/)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Report an issue](https://img.shields.io/badge/Feedback-GitHub_issues-181717?logo=github)](https://github.com/hamlet2k/star-controls/issues/new)
[![Support on Ko-fi](https://img.shields.io/badge/Support-Ko--fi-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/hamlet2k)

</div>

[Download for Windows](https://starcontrols.app/) · [Try the curve editor](https://starcontrols.app/#curves) · [See the overlay](https://starcontrols.app/#tour) · [Release notes](https://github.com/hamlet2k/star-controls/releases/latest)

Star Controls reads your current Star Citizen setup and shows your keyboard, mouse, gamepads, sticks, pedals and panels together. Open the overlay while you play, review what will change and export to the game. Your mappings stay on your PC. No account required.

![Star Controls overlay showing a throttle and its assigned actions](public/showcase/overlay.png)

## Set up your controls

- **Find Button 53.** Press a control to see what it does, or pick it on a photo of your device. Search by action, check for conflicts and use **Listen** to rebind it.
- **Fix stick drift.** Open the curve from a mapped action. Move the stick while adjusting deadzone, saturation, inversion and sensitivity. Compare the current and projected output before exporting.
- **Switch ships.** Keep several mappings for the same controller. Choose another one and export. Create layouts with your own pictures and callouts for different hardware modes.
- **Recover from a slot change.** When Star Citizen renumbers your devices, check the proposed moves in **Review**. Compare **In game** with **After export** before applying changes. Look for settings that require a restart.
- **Keep a cockpit reference.** Print or save a labeled diagram. [Open an example reference sheet](public/showcase/reference.png).

## When your main stick lands at JS9

Star Citizen applies joystick inversion and sensitivity curves to **JS1–JS8**. You can still bind a stick at JS9. Star Controls keeps the saved curve and inversion for a supported slot.

If your cockpit has more than eight joysticks, [optional HidHide integration](https://starcontrols.app/#hidhide) can help without unplugging anything.

1. Open **Settings** to check that HidHide is installed and configured for Star Citizen.
2. In **Devices**, use the eye icon to hide an unused device occupying an earlier slot. Check whether the same USB device supplies several slots before hiding it.
3. Restart Star Citizen and check the new order. The game assigns slot numbers. Once the stick is within JS1–JS8, review and export to apply its saved settings.

If you just want to stop unintended inputs, select **No bindings** for that controller and export. The device keeps its slot. To use it again, select a saved mapping or **Game default** where available, then review and export.

## Upgrading and moving to another PC

Existing SC Mapper users can accept the Windows update. Save pending edits first. To move your setup, export your mappings and custom layouts separately. Each mapping includes bindings and curve options and references its layout. Import custom layouts first so their pictures and callouts are available.

## Legacy browser editor

[Open SC Mapper in your browser](https://sc-mapper.vercel.app/app) using the same browser profile and computer as before.
If you originally used the new domain, [open the editor on Star Controls](https://starcontrols.app/app).
Browser storage is separate for each site. Export local work before clearing site data. Account sign-in,
online profile storage and sync are unavailable in this version.

This repository contains the Star Controls website and the legacy editor. The Windows app is developed in a separate private repository.
<details>
<summary>Legacy browser editor features, supported hardware and file import instructions</summary>


![Devices view: a VKB Gladiator photo template with a callout per control and the actions bound to it](docs/images/devices-view.webp)

![List view: bindings by category with search, input-type toggles and filters](docs/images/list-view.webp)

## Features

**Four views**
- **List**: every action by category and action map, with instant search, input-type toggles (keyboard / mouse /
  joystick / gamepad) and filters (show unbound, customized only, conflicts only). Customized bindings are marked amber.
- **Keyboard**: a heat map of the keyboard and mouse, with a modifier selector and an input inspector that can rebind
  the selected key.
- **Devices**: a picture of each joystick or gamepad with a callout per control (buttons, hats, axes with their live
  value) and the actions bound to it. Callouts light up while you press the control. Save it as PNG or print it.
- **Conflicts**: the same physical input on different actions that are live in overlapping contexts with clashing
  activation modes. By default only overlaps involving your own changes; default-vs-default overlaps on request.

**Editing**
- **Live capture** of keyboard keys (with left / right modifiers), mouse buttons, wheel and axes, gamepad buttons, sticks
  and triggers, and joystick / HOTAS buttons, axes and hats. A manual entry field covers anything the browser can't capture.
- Activation modes and multi-tap per binding, a conflict check on every capture (Replace / Keep both / Listen again),
  undo (Ctrl+Z), reset and revert to the imported file. An **Edit** toggle on every view.
- **Search** that understands inputs: `quantum`, `qntm` (fuzzy), `lalt+n`, `key:f`, `mouse2` / `rmb`, `js2 btn5`,
  `js1_button5`. **Find by pressing**: press a button, hat, axis or key and the view narrows to that exact input.
- **Highlight on press**: press any input and its bindings flash in the current view.
- **Axis settings & curves** per joystick (js1–js8) and gamepad (gp1): invert, exponent, custom response curve with
  draggable points, per-axis deadzone and saturation, with a live chart. Read from and written back to your file.

**Devices and templates**
- **Built-in device templates** with cut-out product photos and callouts for popular sticks, throttles, pedals and panels
  (see [Supported hardware](#supported-hardware)), picked automatically by USB id or device name. Multi-page templates
  show several photos of one device (e.g. the panel and each grip).
- **Template editor**: *Customize a copy* of any template or start a new one. Upload a photo or render of your device,
  place callouts by clicking or with **Press to place** (press each control), group them, and add up to 12 pages.
  Remove photo backgrounds in the browser with U²-Net and frame the images like
  the built-in photos.
- Templates **export and import as JSON** with the picture embedded, so you can share them.
- **Share controller**: one `.sckeymap.json` file per device with its template (custom ones with their photos), every
  binding on that slot (all modes, modifier combos) and its axis curves / deadzones. A friend imports it onto whatever
  slot holds the same device (Merge or Replace, with a preview), then exports their actionmaps.xml as usual.
- **Game slots & controllers**: which hardware is js1, js2, gp1… and which template each one uses. Pick hardware by
  pressing one of its buttons, move mappings between slots, and copy bindings from one slot to another.
- **Input tester**: every connected controller's buttons and axes live, with the Star Citizen input each one maps to.
- **Refresh game state**: when the game renumbers your devices (after unplugging something, for example), drop a fresh
  export onto the page. The app compares the device lists, shows the moves (e.g. *Pedals js3 → js5*) and shifts your
  bindings, hardware, templates and axis settings in one undoable step.

**Files**
- **Import** `actionmaps.xml` or an exported `layout_*_exported.xml` by drag and drop or the file picker. Keep several
  profiles side by side (stored in your browser's `localStorage`).
- **Export** a `layout_<name>_exported.xml` for the game's *Control Profiles* or a full `actionmaps.xml`. Only the
  bindings that differ from the defaults are written, and device options from your file (curves, inverts, deadzones) are kept.
- **Settings → Star Citizen folder**: set your install folder and channel (LIVE / PTU / EPTU / TECH-PREVIEW) and every
  path the app shows follows it, with a copy button.

Default bindings come from the game's own `defaultProfile.xml`, currently **Star Citizen Alpha 4.10.2 LIVE**
(build 4.10.196.36804, Wed Oct 07 2026), extracted from Federico's install and committed in `data/game/`.
Dev and production builds copy these files into `data/raw/` and generate `src/data/defaults.json` without downloading game data.
`global.ini` retains only localization keys used by the defaults builder; trimming it and removing a stray CDATA fragment
from the player action map leave the generated bindings unchanged. When `data/game/` is absent, the builder falls back
to the pinned StarCitizenDiff mirror (`SC_DATA_REF` overrides its revision). `npm run data:fetch` explicitly downloads
mirror data; `npm run data` regenerates from the committed source.

## Data and privacy

- **Browser editing and export.** The editor reads imported binding files and layout images on your device. It saves browser
  profiles and templates in this browser and creates exports as downloads.
- **Feedback.** Submitting a report sends your message, app and browser details, an optional reply address, and a screenshot if
  enabled. The report is emailed to the maintainer through Resend. Voice dictation uses your browser’s speech service, which
  may process microphone audio remotely. See [feedback details](docs/feedback.md).

## Supported hardware

Any keyboard, mouse, gamepad or joystick the browser can see works for capture and binding. Devices without a
built-in template use the generic drawings below, or a template you make yourself.

**Generic templates** (original wireframe drawings): stick (grip + base), throttle (twin levers + control panel),
gamepad (modern dual-stick layout).

**Device templates with photos:**

| Brand | Templates |
| --- | --- |
| Thrustmaster | HOTAS Warthog stick · HOTAS Warthog throttle · T.16000M FCS stick · TWCS throttle · T.Flight Rudder Pedals (TFRP) · Pendular Rudder (TPR) |
| VIRPIL | Alpha Prime (R) stick · VMAX Prime throttle · R1-FALCON Rudder Pedals |
| VKB | Gladiator NXT EVO (Space Combat Grip) · Gunfighter + MCG Ultimate · STECS Mini · STECS Mini Plus · STECS Mk.II + STEM module · STECS Max · STECS Space Mini / Mini Plus / Standard / Max (left-hand) · T-Rudder Mk.V |
| WinCtrl | CarrierAce stick · ViperAce stick · Orion throttle (F-15EX grips, F/A-18 panel) · URSA MINOR throttle (Combat grip) · Orion Combat Rudder Pedals · CarrierAce MFD · CarrierAce PTO 2 · CarrierAce UFC + HUD |
| MOZA | AB6 base + MHG grip, with grip variants for MH16, WinCtrl CarrierAce and WinCtrl ViperAce EX · MTP throttle · MTQ throttle quadrant (Combat, Airbus and Boeing grips) |
| Logitech | G X56 stick · G X56 throttle · G Flight Rudder Pedals (Saitek Pro Flight) |
| Honeycomb | Bravo Throttle Quadrant · Charlie Rudder Pedals |
| MFG | Crosswind V3 Rudder Pedals |
| Azeron | Keypad (photo only: add your own callouts with *Customize a copy*) |

Is your device missing or numbered differently? [Open an issue](https://github.com/hamlet2k/star-controls/issues/new), or
export your own template as JSON and attach it.

**Template feed for other apps:** the built-in templates (pictures, callouts, match rules, button numbers; no bindings) are published
as versioned JSON at [`/templates/index.json`](https://sc-mapper.vercel.app/templates/index.json), with CORS enabled. See
[docs/template-feed.md](docs/template-feed.md).

## How to use

1. **Export your bindings from Star Citizen.** In game: *Options → Keybindings → Advanced Controls Customization →
   Control Profiles → Save Control Settings*. The file lands in
   `<game folder>\LIVE\user\client\0\Controls\Mappings\layout_<name>_exported.xml`. You can also use your live
   `…\LIVE\user\client\0\Profiles\default\actionmaps.xml`.
2. **Import it.** Open the [browser editor](https://sc-mapper.vercel.app/app) and drop the file onto the page (or use
   *Import* in the profile panel).
3. **Check your devices.** Open *Game slots & controllers* to confirm which controller is js1, js2… and which template it
   uses. Press a button on each controller so the browser shows it.
4. **Edit.** Turn on *Edit*, click a binding, press the new input. Use the Conflicts view to clean up clashes.
5. **Export back.** *Export* writes `layout_<name>_exported.xml`. Copy it into the `Controls\Mappings` folder above and load
   it in game from *Control Profiles*, or in the console with `pp_RebindKeys layout_<name>_exported.xml`.

When the game later renumbers your devices, save a fresh export and drop it onto the page to **refresh game state**.

## Browser notes

- **Firefox is recommended for HOTAS setups.** Chromium-based browsers (Chrome, Edge, Brave, Opera…) only expose the
  **first 4 controllers** and at most **32 buttons and 16 axes** per device. Firefox shows every device and all its
  buttons. The app shows a banner when it detects these limits.
- Browsers hide controllers until you **press a button** on them, so press something first.
- Controllers are read through the browser's Gamepad API, so axis and hat numbering can differ from the game's DirectInput
  order on some devices. Check in game and use manual entry if needed.
- Star Citizen reads up to 128 buttons per device; higher buttons can be captured but likely won't work in game.
- Browser profiles are stored locally. Export files to transfer your work.

More detail: [docs/technical-notes.md](docs/technical-notes.md) (data source, file format, value ranges, known limitations).

</details>

## Local development

Requires Node.js 20 or newer.

```bash
npm install
npm run dev            # dev server on http://localhost:5173
npm run build          # type-check + production build to dist/
npm run preview        # serve dist/ on http://localhost:4173
npm run lint           # oxlint
npm test               # unit tests + parse/merge/search/conflict self-test on the sample profile
npm run test:unit      # unit tests + background-removal test
npm run test:e2e       # Playwright e2e against a running preview (Chrome; Firefox checks if installed)
npm run test:fixtures  # download pinned real keybinding files and round-trip them
npm run data           # rebuild src/data/defaults.json from committed data/game/
npm run data:fetch     # download mirror game files and rebuild the defaults
```

`dev`, `build` and the test scripts generate defaults from the committed game data on first run (see
[docs/technical-notes.md](docs/technical-notes.md#data-source)). The UX decisions behind the app are in
[docs/ux-decisions.md](docs/ux-decisions.md).

Optional Vercel feedback delivery uses `RESEND_API_KEY` and `FEEDBACK_TO`; `FEEDBACK_FROM` and Turnstile keys are optional.
Set `VITE_FEEDBACK_CAPTURE=0` to disable in-app capture. See [docs/feedback.md](docs/feedback.md) for all environment variables,
the Resend test-sender restriction and local API testing. Vite preview serves the frontend only.

## Contributing and feedback

Bug reports, missing devices and ideas are welcome: [open an issue](https://github.com/hamlet2k/star-controls/issues/new).
When delivery is configured, the app also has a **Feedback** button (Ctrl/Cmd+Shift+F) for reports with optional annotated screenshots. Pull requests are welcome too; please run `npm run build` and
`npm test` first.

## Support

Star Controls is free. If it saves you an evening of rebinding, you can
[buy me a coffee on Ko-fi](https://ko-fi.com/hamlet2k).

[![Support on Ko-fi](https://img.shields.io/badge/Support-Ko--fi-FF5E5B?logo=ko-fi&logoColor=white&style=for-the-badge)](https://ko-fi.com/hamlet2k)

## License

The web project’s original source code is released under the [MIT License](LICENSE), © 2026 hamlet2k.
Windows installers are distributed separately from this web source.

Not covered by that license:
- **Product photos** in `public/device-photos/` belong to their respective manufacturers.
- **Star Citizen game data** (default bindings and labels) belongs to Cloud Imperium Games.
- **Third-party software and models** (ONNX Runtime Web, the U²-Net-p background-removal model, React and others) keep
  their own licenses.

Details and attributions: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Disclaimer

Star Controls and the legacy SC Mapper editor are unofficial fan projects. Neither is affiliated with, endorsed by or sponsored by Cloud Imperium Games or
Roberts Space Industries. Star Citizen®, Roberts Space Industries® and Cloud Imperium® are trademarks of Cloud Imperium
Rights LLC. Hardware and product names are trademarks of their respective owners and are used only to identify the devices.
