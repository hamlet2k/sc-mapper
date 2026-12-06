# What the browser editor adds

Compared the published web editor with SC Mapper for Windows 0.40.0 on December 6, 2026. This is a workflow comparison of the user-facing controls.

| Workflow | Browser editor | Windows app |
| --- | --- | --- |
| Work on layout files away from the rig | Open an exported layout or `actionmaps.xml` without installing anything. Create, duplicate, name, and switch between complete profiles saved in the browser. | Reads the configured Star Citizen profile and keeps mappings and curves with each device. [Browser profile controls](../src/components/ProfilePanel.tsx) · [Windows device profiles](https://github.com/hamlet2k/sc-tauri/blob/24402523020889aeb9dcc5d9ce7dc55428e84569/src/deviceProfiles.ts) |
| Combine a friend's setup with your own | A controller package can include custom template photos, bindings, and tuning. Preview the import and choose Merge or Replace. | Preview a Windows device mapping, then merge or replace its bindings and curves. A custom template travels separately. The browser’s controller package and the Windows mapping file have different formats. [Browser share and import](../src/components/ShareDialogs.tsx) · [Windows mapping format](https://github.com/hamlet2k/sc-tauri/blob/24402523020889aeb9dcc5d9ce7dc55428e84569/src/export/mappingFile.ts) |
| Undo binding edits | Step back through edits with Ctrl+Z, or revert a profile to its imported state. | Use Undo edit or Ctrl+Z on the selected device before exporting. Imports count as a single edit. [Browser edit history](../src/App.tsx) · [Windows binding controls](https://github.com/hamlet2k/sc-tauri/blob/24402523020889aeb9dcc5d9ce7dc55428e84569/src/views/DeviceMapView.ts) |
| Export a full bindings XML | Preview, copy, or download either an importable game layout or a replacement `actionmaps.xml`. | The normal export writes a layout into the game's mappings folder and tracks whether the game loaded it. [Browser export choices](../src/components/ExportDialog.tsx) · [Windows layout writer](https://github.com/hamlet2k/sc-tauri/blob/24402523020889aeb9dcc5d9ce7dc55428e84569/src-tauri/src/layout.rs) |

Smaller browser conveniences include a multi-controller input tester, copying bindings between joystick slots, and **Submit to feed**, which prepares a GitHub issue for a custom template. Windows already displays live inputs and supports template import and export. [Input tester and slot tools](../src/components/ControllersPanel.tsx) · [Template submission](../src/lib/submitTemplate.ts)

Both apps support visual binding maps, custom photo templates, conflict checks, axis curves and printable sheets. The strongest reason to use Windows on the gaming PC is its direct connection to the installed game. The browser editor can open full game layouts away from the rig and exchange controller packages that bundle custom artwork.

The optional account library runs alongside the browser editor. It can copy browser profiles, share a complete layout, and queue binding edits for a specific linked Windows computer. Players can browse public downloads without an account. [Profile library](https://sc-mapper.vercel.app/library/)


## Linked Windows computers in the new web library

Open **My computers** to select a rig. **All bindings** searches its devices together. A device opens its categorized bindings, mounted diagram, and supported joystick tuning. You can edit actions, activation, curves and inversion, undo or redo, merge or replace a device mapping, save a private copy, or print a binding sheet. Keyboard, mouse, gamepad and JS1 use the factory bindings in the Windows catalog. An intentional clear is stored as an explicit unbind.

**Queue for this computer** saves a reviewed device mapping. Windows applies it to that profile at its next sync. The player exports to Star Citizen from Windows. The comparison uses the last Windows profile report. Hardware capture, physical device order, per-model axis settings and the game's import status require the local client.

**My library** also edits private mapping copies and photo templates. A custom mounted diagram can be resolved when a template with that ID exists in the account. The Windows sync payload carries its ID and name. Built-in pictures come from the shared template feed.

The linked editor uses the Windows 0.40.0 game catalog, build 5.0.202.46035. To update it for a Windows release, run `node scripts/build-rig-catalog.mjs <scActions.json> <joystickOptions.json> <defaultProfile.xml>` with that release's game data. This generates only the game actions, published device defaults, joystick option tree and activation methods used in the linked editor.
