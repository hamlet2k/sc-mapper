import { normalizeCombo } from "../lib/inputs";
import {
  actions as catalogActions,
  actionFor,
  bindingGroups,
  conflictInputs,
  effectiveGroups,
  factory,
  sameBindings,
  slotKind,
} from "./deviceWorkspace";
import type { Binding, InputReport, Mapping } from "./mapping";

export type Signal = "Conflict" | "In game" | "New" | "Shared" | "Cleared";
export const filterNames = [
  "Discrepancies",
  "Conflicts",
  "Shared",
  "Cleared",
] as const;
export type ControlFilter = (typeof filterNames)[number];
export const signalOrder: Signal[] = [
  "Conflict",
  "In game",
  "New",
  "Shared",
  "Cleared",
];
export function matchesFilter(tags: Set<Signal>, filter: ControlFilter) {
  if (filter === "Discrepancies") return tags.has("New") || tags.has("In game");
  return tags.has(filter === "Conflicts" ? "Conflict" : filter);
}
export function parts(input: string) {
  const keys = normalizeCombo(input).split("+");
  const main = keys.pop() || "";
  return { main, layer: keys.join("+") };
}
export function withLayer(input: string, layer: string) {
  return layer && !layer.split("+").includes(input)
    ? normalizeCombo(layer + "+" + input)
    : input;
}
type ControlInfo = {
  ids: Set<string>;
  names: Set<string>;
  tags: Set<Signal>;
  actionTags: Map<string, Set<Signal>>;
};
export function deviceSignals(
  mapping: Mapping,
  reported?: Mapping,
  report?: InputReport,
  peers: Mapping[] = [],
) {
  const groups = effectiveGroups(mapping),
    old = reported ? effectiveGroups(reported) : groups;
  const inputs = new Map<string, ControlInfo>(),
    actions = new Map<string, Set<Signal>>();
  const info = (key: string) => {
    const norm = normalizeCombo(key);
    let hit = inputs.get(norm);
    if (!hit) {
      hit = {
        ids: new Set(),
        names: new Set(),
        tags: new Set(),
        actionTags: new Map(),
      };
      inputs.set(norm, hit);
    }
    return hit;
  };
  const mark = (key: string, id: string, tag: Signal) => {
    const tags = actions.get(id) ?? new Set();
    tags.add(tag);
    actions.set(id, tags);
    if (key.trim()) {
      const control = info(key);
      control.tags.add(tag);
      const atInput = control.actionTags.get(id) ?? new Set<Signal>();
      atInput.add(tag);
      control.actionTags.set(id, atInput);
    }
  };
  const explicit = bindingGroups(mapping.bindings);
  const custom = new Set(
    [...explicit]
      .filter(
        ([, rs]) =>
          !sameBindings(rs, factory(actionFor(rs[0]), mapping.device.jsSlot)),
      )
      .map(([id]) => id),
  );
  const kind = slotKind(mapping.device.jsSlot);
  const physical = new Map(groups);
  const sharedCustom = new Set(custom);
  const keyboardMouse = new Map<string, Map<string, string>>();
  if (kind === "kb" || kind === "mo") {
    for (const peer of peers) {
      if (slotKind(peer.device.jsSlot) !== (kind === "kb" ? "mo" : "kb"))
        continue;
      for (const [id, rows] of effectiveGroups(peer)) {
        const mouseRows = rows.filter((row) =>
          /^(mouse\d|mwheel_|maxis_)/.test(parts(row.input).main),
        );
        if (!mouseRows.length || catalogActions.get(id)?.data?.hidden) continue;
        physical.set(id, [...(physical.get(id) ?? []), ...mouseRows]);
        if (
          !sameBindings(rows, factory(actionFor(rows[0]), peer.device.jsSlot))
        )
          sharedCustom.add(id);
        if (kind === "mo")
          for (const row of mouseRows) {
            const key = normalizeCombo(row.input);
            const names = keyboardMouse.get(key) ?? new Map();
            names.set(id, actionFor(row).label);
            keyboardMouse.set(key, names);
          }
      }
    }
  }
  const clashes = conflictInputs(physical, sharedCustom);
  const joystickActions = new Set<string>();
  if (kind === "js")
    for (const p of peers)
      if (slotKind(p.device.jsSlot) === "js")
        for (const [id, rows] of bindingGroups(p.bindings))
          if (
            rows.some((b) => b.input.trim()) &&
            !sameBindings(rows, factory(actionFor(rows[0]), p.device.jsSlot))
          )
            joystickActions.add(id);
  for (const [id, rows] of groups)
    for (const b of rows) {
      if (catalogActions.get(id)?.data?.hidden) continue;
      if (!b.input.trim()) {
        mark("", id, "Cleared");
        for (const def of factory(actionFor(b), mapping.device.jsSlot))
          mark(def.input, id, "Cleared");
        continue;
      }
      const entry = info(b.input);
      entry.ids.add(id);
      entry.names.add(actionFor(b).label);
      if (
        clashes.get(normalizeCombo(b.input))?.has(id) ||
        (custom.has(id) && joystickActions.has(id))
      )
        mark(b.input, id, "Conflict");
    }
  for (const [key, linked] of keyboardMouse) {
    const entry = info(key);
    for (const [id, label] of linked) {
      entry.ids.add(id);
      entry.names.add(label);
      if (clashes.get(key)?.has(id)) mark(key, id, "Conflict");
    }
  }
  for (const [key, entry] of inputs)
    if (entry.ids.size > 1) for (const id of entry.ids) mark(key, id, "Shared");
  for (const id of new Set([...groups.keys(), ...old.keys()])) {
    const before = old.get(id) ?? [],
      after = groups.get(id) ?? [];
    if (sameBindings(before, after)) continue;
    const on = (rows: Binding[], key: string) =>
      rows.filter((b) => normalizeCombo(b.input) === key);
    for (const key of new Set(
      [...before, ...after].map((b) => normalizeCombo(b.input)),
    )) {
      if (sameBindings(on(before, key), on(after, key))) continue;
      mark(key, id, "New");
      if (!key || !on(after, key).length) mark(key, id, "Cleared");
    }
  }
  for (const side of ["local", "game"] as const)
    for (const n of report?.[side] ?? [])
      for (const id of n.actions) {
        mark(n.input, id, side === "local" ? "New" : "In game");
        if (n.cleared) mark(n.input, id, "Cleared");
      }
  return { inputs, actions, keyboardMouse };
}
export type ControlSignals = ReturnType<typeof deviceSignals>;
