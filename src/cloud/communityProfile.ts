import { buildExport, exportFileName } from "../lib/exporter";
import { parseActionMaps } from "../lib/importer";
import type { DefaultsData, Profile } from "../lib/types";
import defaults from "../data/defaults.json";

export function shareProfile(doc: Record<string, unknown>, name: string) {
  const profile = doc.profile as Profile;
  if (!profile || !profile.rebinds || !Array.isArray(profile.devices))
    throw new Error("This profile has no readable bindings.");
  const types = {
    js: "joystick",
    gp: "gamepad",
    kb: "keyboard",
    mo: "mouse",
  } as const;
  const options = {
    format: "layout" as const,
    name,
    devices: profile.devices.map((d) => ({
      type: types[d.slot],
      instance: d.instance,
      product: d.rawProduct || d.product,
      unknown: d.unknown,
    })),
  };
  const layout = buildExport(defaults as DefaultsData, profile, options);
  return { format: "sc-mapper-community-profile", version: 1, layout };
}

export function readSharedProfile(doc: Record<string, unknown>, name: string) {
  if (
    doc.format !== "sc-mapper-community-profile" ||
    typeof doc.layout !== "string" ||
    doc.layout.length > 1500000
  )
    throw new Error("This shared profile is unreadable.");
  const fileName = exportFileName({ format: "layout", name });
  const profile = parseActionMaps(doc.layout, fileName);
  return {
    profile: { ...profile, id: "library-copy", name, importedAt: "" },
    slots: null,
  };
}
