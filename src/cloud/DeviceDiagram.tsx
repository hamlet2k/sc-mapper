import { useEffect, useMemo, useState } from "react";
import { DeviceCanvas } from "../components/DeviceCanvas";
import { keyLabel } from "../lib/inputs";
import { MAIN, NAV, NUMPAD, MOUSE } from "../lib/keyboardLayout";
import {
  inputRole,
  coveredInputs,
  splitCombo,
  cleanTemplate,
  type DeviceTemplate,
} from "../lib/templates";
import { cloud } from "./client";
import { portable } from "./library";
import type { Mapping } from "./mapping";
import {
  actionFor,
  actionId,
  bindingGroups,
  conflictingActions,
  sameBindings,
  effectiveGroups,
  inputName,
  slotKind,
} from "./deviceWorkspace";

export async function mountedTemplate(
  owner: string,
  id: string,
): Promise<DeviceTemplate | null> {
  if (/^builtin-[a-z0-9-]+$/.test(id)) {
    const r = await fetch("/templates/" + encodeURIComponent(id) + ".json");
    if (r.ok) return { ...((await r.json()) as DeviceTemplate), builtin: true };
    if (r.status !== 404) throw new Error("Could not load the device picture.");
  }
  const { data, error } = await cloud
    .from("mapper_library")
    .select("document")
    .eq("owner_id", owner)
    .eq("kind", "template")
    .eq("document->>id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? cleanTemplate(await portable(data.document)) : null;
}
export default function DeviceDiagram({
  owner,
  mapping,
  choose,
  reported,
}: {
  owner: string;
  mapping: Mapping;
  reported: Mapping;
  choose: (
    label: string,
    positions: { input: string; label: string }[],
  ) => void;
}) {
  const slot = slotKind(mapping.device.jsSlot),
    mounted = mapping.device.template;
  const id =
    slot === "gp" && (!mounted || mounted.id === "builtin-gamepad-xbox")
      ? "builtin-gamepad"
      : (mounted?.id ?? "");
  const [template, setTemplate] = useState<DeviceTemplate | null>(null),
    [status, setStatus] = useState("");
  const [callout, select] = useState(""),
    [chosenView, setView] = useState("");
  const [search, setSearch] = useState(""),
    [filters, setFilters] = useState<string[]>([]);
  const marks = useMemo(() => {
    const result = new Map<string, Set<string>>();
    function flag(input: string, value: string) {
      if (!input.trim()) return;
      const key = splitCombo(input).main;
      const tags = result.get(key) ?? new Set();
      tags.add(value);
      result.set(key, tags);
    }
    const groups = effectiveGroups(mapping),
      before = effectiveGroups(reported);
    const conflicts = conflictingActions(
      groups,
      new Set(bindingGroups(mapping.bindings).keys()),
    );
    const uses = new Map<string, Set<string>>();
    for (const id of new Set([...groups.keys(), ...before.keys()])) {
      const next = groups.get(id) ?? [],
        old = before.get(id) ?? [];
      if (!sameBindings(next, old))
        for (const b of [...next, ...old]) flag(b.input, "Changed");
      for (const b of old)
        if (b.input.trim() && !next.some((n) => n.input === b.input))
          flag(b.input, "Cleared");
      for (const b of next) {
        if (!b.input.trim()) continue;
        const ids = uses.get(b.input) ?? new Set();
        ids.add(actionId(b));
        uses.set(b.input, ids);
        if (conflicts.has(id)) flag(b.input, "Conflicts");
      }
    }
    for (const [input, ids] of uses) if (ids.size > 1) flag(input, "Shared");
    return result;
  }, [mapping, reported]);
  const inputs = useMemo(() => {
    const result = new Map<string, string[]>();
    for (const rows of effectiveGroups(mapping).values())
      for (const b of rows)
        if (b.input.trim()) {
          const { main, prefix } = splitCombo(b.input);
          const names = result.get(main) ?? [];
          names.push((prefix ? prefix + " + " : "") + actionFor(b).label);
          result.set(main, names);
        }
    return result;
  }, [mapping]);
  useEffect(() => {
    let active = true;
    if (!id || slot === "kb" || slot === "mo") return;
    setStatus("Loading device picture…");
    setTemplate(null);
    void mountedTemplate(owner, id)
      .then((t) => {
        if (active) {
          setTemplate(t);
          setView("");
          setStatus(
            t
              ? ""
              : "Upload this mounted template to My library to see its diagram.",
          );
        }
      })
      .catch((e) => {
        if (active) setStatus(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, owner, slot]);
  if (slot === "kb" || slot === "mo") {
    const keyButton = (key: string, label = keyLabel(key, slot)) => (
      <button
        aria-label={label}
        title={(inputs.get(key) ?? []).join(", ") || label}
        className={inputs.has(key) ? "assigned-key" : ""}
        aria-pressed={callout === key}
        onClick={() => {
          select(key);
          choose(label, [{ input: key, label }]);
        }}
      >
        {label}
      </button>
    );
    if (slot === "mo")
      return (
        <div className="mouse-buttons" aria-label="Mouse controls">
          {MOUSE.map((key) => (
            <div key={key}>{keyButton(key)}</div>
          ))}
        </div>
      );
    return (
      <div className="keyboard-scroll">
        <div className="physical-keyboard" aria-label="Keyboard controls">
          {[MAIN, NAV].map((section, i) => (
            <div className="keyboard-section" key={i}>
              {section.map((row, i) => (
                <div className="key-row" key={i}>
                  {row.map((k, j) =>
                    "k" in k ? (
                      <div key={j} style={{ flex: k.w ?? 1 }}>
                        {keyButton(k.k, k.label)}
                      </div>
                    ) : (
                      <span key={j} style={{ flex: k.gap }} />
                    ),
                  )}
                </div>
              ))}
            </div>
          ))}
          <div className="keyboard-numpad">
            {NUMPAD.map(([key, col, row, w, h]) => (
              <div
                key={key}
                style={{
                  gridArea:
                    row - 1 + " / " + col + " / span " + h + " / span " + w,
                }}
              >
                {keyButton(key)}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (!template)
    return (
      <p>
        {status ||
          "Choose a mounted template in Windows to see its device picture."}
      </p>
    );
  const first = template.views?.[0]?.id;
  const counts = new Map<string, number>();
  for (const c of template.callouts) {
    const v = c.view ?? first;
    if (v && coveredInputs(c).some((i) => inputs.has(i)))
      counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const view =
    chosenView ||
    (template.views?.length &&
      template.views.reduce((best, v) =>
        (counts.get(v.id) ?? 0) > (counts.get(best.id) ?? 0) ? v : best,
      ).id) ||
    "";
  const visible = template.callouts.filter(
    (c) => !view || (c.view ?? template.views?.[0]?.id) === view,
  );
  function selectCallout(id: string) {
    select(id);
    const c = template!.callouts.find((c) => c.id === id);
    if (c)
      choose(
        c.label || c.id,
        coveredInputs(c).map((input) => ({
          input,
          label:
            (c.inputs.includes(input) &&
              inputRole(c, c.inputs.indexOf(input))) ||
            inputName(input),
        })),
      );
  }
  const match = (keys: string[], label: string) =>
    filters.every((f) => keys.some((k) => marks.get(k)?.has(f))) &&
    [label, ...keys, ...keys.flatMap((k) => inputs.get(k) ?? [])]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  return (
    <section className="diagram-panel" aria-label="Device picture">
      {!!template.views?.length && (
        <div className="view-switch" role="group" aria-label="Photo views">
          {template.views.map((v) => (
            <button
              aria-pressed={v.id === view}
              key={v.id}
              onClick={() => {
                setView(v.id);
                select("");
                choose("", []);
              }}
            >
              {v.label} <small>{counts.get(v.id) ?? 0}</small>
            </button>
          ))}
        </div>
      )}
      <div className="diagram-filters">
        <input
          aria-label="Find a control"
          type="search"
          placeholder="Find a control or binding…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {["Changed", "Conflicts", "Shared", "Cleared"].map((f) => (
          <button
            key={f}
            aria-pressed={filters.includes(f)}
            onClick={() =>
              setFilters(
                filters.includes(f)
                  ? filters.filter((q) => q !== f)
                  : [...filters, f],
              )
            }
          >
            {f}
          </button>
        ))}
      </div>
      <div className="diagram-scroll">
        <DeviceCanvas
          template={template}
          view={view || undefined}
          minWidth={480}
          selected={callout}
          onSelect={selectCallout}
          stateOf={(c) => ({
            active: false,
            dim: !match(coveredInputs(c), c.label || c.id),
            tone: coveredInputs(c).some((k) => inputs.has(k))
              ? "bound"
              : "unbound",
          })}
          renderLabel={(c) => {
            const keys = coveredInputs(c);
            const labels = keys.flatMap((k) => {
              const names = inputs.get(k) ?? [];
              if (!names.length) return [];
              const idx = c.inputs.indexOf(k);
              const role =
                keys.length > 1 && idx >= 0
                  ? inputRole(c, idx) || inputName(k)
                  : "";
              return [
                (role ? role + "  " : "") +
                  names[0] +
                  (names.length > 1 ? " +" + (names.length - 1) : ""),
              ];
            });
            return (
              <button
                className="diagram-label"
                aria-label={c.label || c.id}
                aria-pressed={c.id === callout}
                onClick={() => selectCallout(c.id)}
              >
                <b>{c.label || c.id}</b>
                {labels.length ? (
                  labels
                    .slice(0, 3)
                    .map((name, i) => <span key={i}>{name}</span>)
                ) : (
                  <span>—</span>
                )}
                {labels.length > 3 && <small>+{labels.length - 3} more</small>}
              </button>
            );
          }}
        />
      </div>
      {(filters.length > 0 || search.trim()) && (
        <small role="status">
          {
            visible.filter((c) => match(coveredInputs(c), c.label || c.id))
              .length
          }{" "}
          matching controls in this view
        </small>
      )}
      {(() => {
        const drawn = new Set(template.callouts.flatMap(coveredInputs));
        const extra = Array.from(inputs.keys()).filter((k) => !drawn.has(k));
        return (
          extra.length > 0 && (
            <div className="extra-controls">
              <small>Not on the picture ({extra.length})</small>
              {extra.map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    select("");
                    choose(inputName(k), [{ input: k, label: inputName(k) }]);
                  }}
                >
                  {inputName(k)} · {inputs.get(k)?.[0]}
                </button>
              ))}
            </div>
          )
        );
      })()}
    </section>
  );
}
