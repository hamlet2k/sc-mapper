import { useEffect, useMemo, useState } from "react";
import { DeviceCanvas } from "../components/DeviceCanvas";
import { keyLabel } from "../lib/inputs";
import { MAIN, NAV, NUMPAD, MOUSE } from "../lib/keyboardLayout";
import {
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
}: {
  owner: string;
  mapping: Mapping;
  choose: (control: string) => void;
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
    [view, setView] = useState("");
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
          setView(t?.views?.[0]?.id ?? "");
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
    const rows =
      slot === "mo"
        ? [MOUSE]
        : [...MAIN, ...NAV]
            .map((row) => row.flatMap((k) => ("k" in k ? [k.k] : [""])))
            .concat([NUMPAD.map((k) => k[0])]);
    return (
      <div className="key-board" aria-label={mapping.device.name}>
        {rows.map((row, i) => (
          <div key={i}>
            {row.map((key, j) =>
              key ? (
                <button
                  className={inputs.has(key) ? "assigned-key" : ""}
                  key={key}
                  title={(inputs.get(key) ?? []).join(", ") || key}
                  onClick={() => choose(key)}
                >
                  {keyLabel(key, slot)}
                </button>
              ) : (
                <span key={j} />
              ),
            )}
          </div>
        ))}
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
  const selected = template.callouts.find((c) => c.id === callout);
  return (
    <section aria-label="Device picture">
      <div className="controls">
        <strong>{template.name}</strong>
        {!!template.views?.length && (
          <label>
            View
            <select
              aria-label="View"
              value={view}
              onChange={(e) => {
                setView(e.target.value);
                select("");
              }}
            >
              {template.views.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Control
          <select
            aria-label="Control"
            value={callout}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Choose a control</option>
            {template.callouts
              .filter(
                (c) => !view || (c.view ?? template.views?.[0]?.id) === view,
              )
              .map((c) => (
                <option value={c.id} key={c.id}>
                  {c.label || c.id}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="diagram-scroll">
        <DeviceCanvas
          template={template}
          view={view || undefined}
          minWidth={530}
          selected={callout}
          onSelect={select}
          stateOf={(c) => ({
            active: false,
            tone: coveredInputs(c).some((i) => inputs.has(i))
              ? "bound"
              : "unbound",
          })}
          renderLabel={(c) => (
            <>
              <b>{c.label || c.id}</b>
              <div>
                {coveredInputs(c)
                  .flatMap((i) => inputs.get(i) || [])
                  .join(" · ") ||
                  c.inputs.filter(Boolean).map(inputName).join(" · ")}
              </div>
            </>
          )}
        />
      </div>
      {selected && (
        <div className="controls">
          <strong>{selected.label || selected.id}</strong>
          {coveredInputs(selected).map((k, i) => (
            <button key={k} onClick={() => choose(k)}>
              {inputName(k)}
              {selected.positionLabels?.[i]
                ? " · " + selected.positionLabels[i]
                : ""}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
