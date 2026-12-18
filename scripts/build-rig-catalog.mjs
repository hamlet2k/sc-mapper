// Build the linked-computer catalog from the game-data extracts bundled with a Windows release.
import { readFileSync, writeFileSync } from "node:fs";
import { XMLParser } from "fast-xml-parser";
const [actionFile, curveFile, profileFile] = process.argv.slice(2);
if (!profileFile)
  throw new Error(
    "Supply scActions.json, joystickOptions.json and the game's defaultProfile.xml.",
  );
const { meta, maps } = JSON.parse(readFileSync(actionFile, "utf8"));
const joystick = JSON.parse(readFileSync(curveFile, "utf8"));
const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
}).parse(readFileSync(profileFile, "utf8"));
const activationModes = xml.profile.ActivationModes.ActivationMode.map(
  (mode) => mode.name,
);
const catalog = {
  version: meta.version,
  activationModes,
  joystick,
  maps: maps.map((map) => ({
    name: map.name,
    label: map.label,
    actions: map.actions.map((action) => ({
      name: action.name,
      label: action.label,
      ...(action.mode ? { mode: action.mode } : {}),
      ...(action.hidden ? { hidden: true } : {}),
      d: ["kb", "mo", "js", "gp"].flatMap((slot) =>
        [action[slot], ...(action[slot + "x"] ?? [])]
          .filter(Boolean)
          .map((input) => ({ slot, input })),
      ),
    })),
  })),
};
writeFileSync(
  new URL("../src/cloud/game-catalog.json", import.meta.url),
  JSON.stringify(catalog) + "\n",
);
console.log(
  catalog.version,
  maps.reduce((n, m) => n + m.actions.length, 0),
  "actions,",
  joystick.groups.length,
  "joystick tuning groups,",
  activationModes.length,
  "activation methods",
);
