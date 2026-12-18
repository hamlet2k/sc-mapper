export type Binding = {
  actionmap: string;
  action: string;
  input: string;
  activation_mode: string | null;
  multi_tap: string | null;
};
export type Mapping = {
  format: "sc-mapper-device-mapping";
  version: 1;
  app: "sc-mapper-desktop";
  savedAt: string;
  device: {
    name: string;
    productName: string;
    vidPid: string;
    jsSlot: number;
    template: { id: string; name: string } | null;
  };
  bindings: Binding[];
  optionsXml: string;
};
export type Rig = { id: string; name: string; last_seen: string };
export type InputNotice = {
  input: string;
  actions: string[];
  cleared: boolean;
};
export type InputReport = { local: InputNotice[]; game: InputNotice[] };
// Reports stay on the linked rig. Downloads, proposals, and community copies carry only the mapping.
export function unpackDevice(row: CloudDevice): CloudDevice {
  const inputReport = row.input_report as Partial<InputReport> | null;
  const valid = (rows: unknown): rows is InputNotice[] =>
    Array.isArray(rows) &&
    rows.every(
      (n) =>
        n &&
        typeof n.input === "string" &&
        typeof n.cleared === "boolean" &&
        Array.isArray(n.actions) &&
        n.actions.every((a: unknown) => typeof a === "string"),
    );
  return {
    ...row,
    mapping: checkedMapping(row.mapping),
    inputReport:
      inputReport && valid(inputReport.local) && valid(inputReport.game)
        ? { local: inputReport.local, game: inputReport.game }
        : undefined,
  };
}
export type CloudDevice = {
  input_report?: unknown;
  inputReport?: InputReport;
  rig_id: string;
  device_key: string;
  revision: number;
  mapping: Mapping;
  content_hash: string;
  pending: Mapping | null;
  base_hash: string | null;
};
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const pairs = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return (
      "{" +
      pairs.map(([k, v]) => JSON.stringify(k) + ":" + canonical(v)).join(",") +
      "}"
    );
  }
  return JSON.stringify(value);
}
export async function digest(data: string | ArrayBuffer): Promise<string> {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export const mappingHash = (m: Mapping) =>
  digest(canonical({ bindings: m.bindings, optionsXml: m.optionsXml }));
export function checkedMapping(raw: unknown): Mapping {
  const m = raw as Partial<Mapping> | null;
  if (
    !m ||
    m.format !== "sc-mapper-device-mapping" ||
    m.version !== 1 ||
    !m.device ||
    typeof m.device.name !== "string" ||
    !Array.isArray(m.bindings) ||
    m.bindings.length > 5000 ||
    typeof m.optionsXml !== "string" ||
    m.optionsXml.length >= 200000
  )
    throw new Error("Choose a Windows SC Mapper device mapping file.");
  for (const b of m.bindings) {
    if (
      !b ||
      ![b.actionmap, b.action].every(
        (s) => typeof s === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(s),
      ) ||
      typeof b.input !== "string" ||
      !/^( |[a-z0-9_+]{1,40})$/.test(b.input) ||
      ![b.activation_mode, b.multi_tap].every(
        (v) =>
          v == null || (typeof v === "string" && /^[a-z0-9_]{1,30}$/.test(v)),
      )
    )
      throw new Error("This mapping has an invalid action or input.");
  }
  if (
    m.optionsXml &&
    (/<[!?]/.test(m.optionsXml) ||
      new DOMParser()
        .parseFromString(
          "<options>" + m.optionsXml + "</options>",
          "application/xml",
        )
        .querySelector("parsererror"))
  )
    throw new Error("The mapping has invalid curve settings.");
  return m as Mapping;
}
export function fileName(name: string) {
  return (
    (name.replace(/[^a-z0-9-]+/gi, "-").slice(0, 70) || "sc-mapper") + ".json"
  );
}
