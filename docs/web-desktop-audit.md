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
