import assert from "node:assert/strict";
import { deviceSignals, parts, withLayer } from "../src/cloud/controlSignals";
import {
  unpackDevice,
  type Mapping,
  type Binding,
  type CloudDevice,
} from "../src/cloud/mapping";
const b = (action: string, input: string, actionmap = "player"): Binding => ({
  actionmap,
  action,
  input,
  activation_mode: null,
  multi_tap: null,
});
const profile = (bindings: Binding[], jsSlot = 1002): Mapping => ({
  format: "sc-mapper-device-mapping",
  version: 1,
  app: "sc-mapper-desktop",
  savedAt: "",
  device: {
    jsSlot,
    name: "Mouse",
    productName: "",
    vidPid: "",
    template: null,
  },
  bindings,
  optionsXml: "",
});
const before = profile([
  b("leanleft", "lalt+mouse4"),
  b("leanleft", "mouse5"),
  b("leanright", "lalt+mouse4"),
  b("reload", "mouse1"),
]);
const after = profile([...before.bindings.slice(0, 3), b("reload", "mouse2")]);
const report = {
  local: [],
  game: [{ input: "mouse3", actions: ["player/crouch"], cleared: false }],
};
const view = deviceSignals(after, before, report);
assert(view.inputs.get("lalt+mouse4")?.tags.has("Conflict"));
assert(!view.inputs.get("mouse5")?.tags.has("Conflict"));
assert(
  !view.inputs
    .get("mouse5")
    ?.actionTags.get("player/leanleft")
    ?.has("Conflict"),
);
assert(
  view.inputs
    .get("lalt+mouse4")
    ?.actionTags.get("player/leanleft")
    ?.has("Conflict"),
);
assert(view.inputs.get("mouse1")?.tags.has("Cleared"));
assert(view.inputs.get("mouse2")?.tags.has("New"));
assert(view.inputs.get("mouse3")?.tags.has("In game"));
assert(view.actions.get("player/crouch")?.has("In game"));
const shared = deviceSignals(
  profile(
    [
      b("v_boost", "button32", "vehicle_driver"),
      b("v_afterburner", "button32", "spaceship_movement"),
    ],
    7,
  ),
);
assert(shared.inputs.get("button32")?.tags.has("Shared"));
assert(!shared.inputs.get("button32")?.tags.has("Conflict"));
assert.equal(parts("rctrl+lalt+mouse2").layer, "lalt+rctrl");
assert.equal(parts("lctrl").layer, "");
assert.equal(withLayer("mouse2", "rctrl+lalt"), "lalt+rctrl+mouse2");
assert.equal(withLayer("shoulderl", "shoulderl"), "shoulderl");
const device = unpackDevice({
  mapping: before,
  input_report: report,
} as unknown as CloudDevice);
assert.deepEqual(device.inputReport, report);
assert(!("input_report" in device.mapping));
assert.equal(
  unpackDevice({ mapping: before } as CloudDevice).inputReport,
  undefined,
);
console.log(
  "Passed exact chords, additional bindings, legitimate sharing, desktop observations and portable mapping isolation.",
);

const mouseSlot = profile([b("leanleft", "lalt+mouse4")], 1002);
const kbSlot = profile([b("leanright", "lalt+mouse4")], 1001);
for (const [own, peer] of [
  [mouseSlot, kbSlot],
  [kbSlot, mouseSlot],
]) {
  assert(
    deviceSignals(own, undefined, undefined, [peer])
      .inputs.get("lalt+mouse4")
      ?.tags.has("Conflict"),
  );
}
assert(
  deviceSignals(mouseSlot, undefined, undefined, [kbSlot])
    .keyboardMouse.get("lalt+mouse4")
    ?.has("player/leanright"),
);
