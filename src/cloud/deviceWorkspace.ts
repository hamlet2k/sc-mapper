import { contextOf, contextsOverlap, modeBucket } from "../lib/groups";
import game from "./game-catalog.json";
import type { DefaultAction, OptionTree, Slot } from "../lib/types";
import { normalizeCombo } from "../lib/inputs";
import type { Binding, Mapping } from "./mapping";

const catalog = game as {
  version: string;
  activationModes: string[];
  joystick: OptionTree;
  maps: { name: string; label: string; actions: DefaultAction[] }[];
};
export const catalogVersion = catalog.version;
export type Action = {
  id: string;
  map: string;
  name: string;
  label: string;
  group: string;
  data?: DefaultAction;
};
export const actions = new Map<string, Action>();
for (const map of catalog.maps) {
  for (const a of map.actions) {
    const id = map.name + "/" + a.name;
    actions.set(id, {
      id,
      map: map.name,
      name: a.name,
      label: a.label || a.name,
      group: map.label || map.name,
      data: a,
    });
  }
}
export const actionId = (b: Binding) => b.actionmap + "/" + b.action;
export function actionFor(b: Binding): Action {
  return (
    actions.get(actionId(b)) ?? {
      id: actionId(b),
      name: b.action,
      label: b.action,
      map: b.actionmap,
      group: b.actionmap,
    }
  );
}
export function slotKind(slot: number): Slot {
  return (
    ({ 1001: "kb", 1002: "mo", 1003: "gp" } as Record<number, Slot>)[slot] ??
    "js"
  );
}
export function deviceLabel(m: Mapping) {
  return (
    m.device.name +
    (slotKind(m.device.jsSlot) === "js" ? " (JS" + m.device.jsSlot + ")" : "")
  );
}
export const axisTree = (slot: number) =>
  slotKind(slot) === "js" ? catalog.joystick : undefined;
export const modes = [...catalog.activationModes].sort();
export function binding(
  a: Action,
  input: string,
  mode: string | null = null,
): Binding {
  return {
    actionmap: a.map,
    action: a.name,
    input,
    activation_mode: mode,
    multi_tap: mode?.startsWith("double_tap") ? "2" : null,
  };
}
export function factory(a: Action, slot: number): Binding[] {
  const kind = slotKind(slot);
  if (kind === "js" && slot !== 1) return [];
  const inputs = new Set(
    a.data?.d
      .filter((b) => b.slot === kind)
      .map((b) =>
        normalizeCombo(b.input)
          .replaceAll("]", "rbracket")
          .replaceAll("[", "lbracket"),
      )
      .filter(Boolean),
  );
  return Array.from(inputs, (input) => binding(a, input));
}
export function bindingGroups(rows: Binding[]) {
  const groups = new Map<string, Binding[]>();
  for (const b of rows) {
    const id = actionId(b);
    const group = groups.get(id);
    if (group) group.push(b);
    else groups.set(id, [b]);
  }
  return groups;
}
export function effectiveGroups(m: Mapping) {
  const groups = bindingGroups(m.bindings);
  if (m.device.jsSlot === 1 || slotKind(m.device.jsSlot) !== "js") {
    for (const a of actions.values()) {
      if (groups.has(a.id)) continue;
      const defaults = factory(a, m.device.jsSlot);
      if (defaults.length) groups.set(a.id, defaults);
    }
  }
  return groups;
}
export function setAction(m: Mapping, a: Action, rows: Binding[]): Mapping {
  const first = m.bindings.findIndex((b) => actionId(b) === a.id);
  const other = m.bindings.filter((b) => actionId(b) !== a.id);
  other.splice(
    first < 0 ? other.length : first,
    0,
    ...(rows.length ? rows : [binding(a, " ")]),
  );
  return { ...m, bindings: other };
}
export function clearDevice(m: Mapping) {
  return {
    ...m,
    bindings: Array.from(effectiveGroups(m).values(), ([b]) =>
      binding(actionFor(b), " "),
    ),
  };
}
export function restoreDevice(m: Mapping) {
  const result: Binding[] = [];
  for (const [id, bs] of effectiveGroups(m)) {
    const a = actions.get(id) ?? actionFor(bs[0]);
    const defaults = factory(a, m.device.jsSlot);
    result.push(...(defaults.length ? defaults : [binding(a, " ")]));
  }
  return { ...m, bindings: result };
}
export function readOptions(xml: string) {
  const doc = new DOMParser().parseFromString(
    "<options>" + xml + "</options>",
    "application/xml",
  );
  if (doc.querySelector("parsererror"))
    throw new Error("The curve settings contain invalid XML.");
  return doc.documentElement;
}
export const optionXml = (root: Element) =>
  Array.from(root.children, (el) =>
    new XMLSerializer().serializeToString(el),
  ).join("\n");
export function importMapping(
  target: Mapping,
  source: Mapping,
  merge: boolean,
) {
  if (slotKind(target.device.jsSlot) !== slotKind(source.device.jsSlot))
    throw new Error("Choose a mapping for the same device type.");
  if (!merge)
    return {
      ...target,
      bindings: source.bindings,
      optionsXml: source.optionsXml,
    };
  const incoming = bindingGroups(source.bindings);
  const occupied = new Set(
    source.bindings.map((b) => normalizeCombo(b.input)).filter(Boolean),
  );
  const explicit = bindingGroups(target.bindings);
  const bindings: Binding[] = [];
  for (const [id, rows] of effectiveGroups(target)) {
    if (incoming.has(id)) continue;
    const keep = rows.filter(
      (b) => !b.input.trim() || !occupied.has(normalizeCombo(b.input)),
    );
    if (keep.length !== rows.length)
      bindings.push(
        ...(keep.length ? keep : [binding(actionFor(rows[0]), " ")]),
      );
    else if (explicit.has(id)) bindings.push(...rows);
  }
  let optionsXml = target.optionsXml;
  if (source.optionsXml.trim()) {
    const root = readOptions(optionsXml),
      imported = Array.from(readOptions(source.optionsXml).children);
    const updated = new Set(imported.map((el) => el.tagName));
    for (const el of Array.from(root.children))
      if (updated.has(el.tagName)) el.remove();
    for (const el of imported)
      root.appendChild(root.ownerDocument.importNode(el, true));
    optionsXml = optionXml(root);
  }
  return { ...target, bindings: [...bindings, ...source.bindings], optionsXml };
}
export function sameBindings(a: Binding[] = [], b: Binding[] = []) {
  const key = (v: Binding) =>
    JSON.stringify([
      normalizeCombo(v.input),
      v.activation_mode || "",
      v.multi_tap || "",
    ]);
  return (
    JSON.stringify(a.map(key).sort()) === JSON.stringify(b.map(key).sort())
  );
}
export function sharedInputs(groups: Map<string, Binding[]>) {
  const users = new Map<string, Set<string>>();
  for (const [id, rows] of groups)
    for (const b of rows) {
      const key = normalizeCombo(b.input);
      if (!key) continue;
      if (!users.has(key)) users.set(key, new Set());
      users.get(key)!.add(id);
    }
  return users;
}
export function inputName(input: string) {
  return input.trim() ? input.replace(/\bbutton(\d+)\b/g, "B$1") : "Unbound";
}

// Use the classic editor's game contexts and activation buckets on each reported device.
export function conflictingActions(
  groups: Map<string, Binding[]>,
  custom: Set<string>,
) {
  const byInput = new Map<string, Binding[]>();
  const conflicts = new Set<string>();
  for (const rows of groups.values())
    for (const b of rows) {
      if (!b.input.trim()) continue;
      const input = normalizeCombo(b.input);
      const previous = byInput.get(input) ?? [];
      for (const other of previous) {
        if (
          b.action === other.action ||
          (!custom.has(actionId(b)) && !custom.has(actionId(other)))
        )
          continue;
        if (
          !contextsOverlap(contextOf(b.actionmap), contextOf(other.actionmap))
        )
          continue;
        const activation = (row: Binding) =>
          modeBucket(row.activation_mode || actionFor(row).data?.mode);
        if (
          activation(b) === activation(other) &&
          Number(b.multi_tap || 1) === Number(other.multi_tap || 1)
        ) {
          conflicts.add(actionId(b));
          conflicts.add(actionId(other));
        }
      }
      previous.push(b);
      byInput.set(input, previous);
    }
  return conflicts;
}
