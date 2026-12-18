import { useEffect, useMemo, useState } from "react";
import gamepadPhotos from "../lib/gamepadPhotos.json";
import { DeviceCanvas } from "../components/DeviceCanvas";
import { isModifier, keyLabel } from "../lib/inputs";
import { MAIN, NAV, NUMPAD, MOUSE } from "../lib/keyboardLayout";
import {
  inputRole,
  coveredInputs,
  cleanTemplate,
  type DeviceTemplate,
} from "../lib/templates";
import { cloud } from "./client";
import { portable } from "./library";
import type { Mapping } from "./mapping";
import { inputName, slotKind } from "./deviceWorkspace";

import { mousePicture } from "./mousePicture";
import {
  matchesFilter,
  withLayer,
  parts,
  type Signal,
  type ControlFilter,
  type ControlSignals,
} from "./controlSignals";
import {
  ControlToolbar,
  SignalBadges,
  modLabel,
  useHeldLayer,
} from "./ControlToolbar";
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
  signals,
  gameReportAvailable,
}: {
  owner: string;
  mapping: Mapping;
  signals: ControlSignals;
  gameReportAvailable: boolean;
  choose: (
    label: string,
    positions: { input: string; label: string }[],
  ) => void;
}) {
  const slot = slotKind(mapping.device.jsSlot),
    mounted = mapping.device.template;
  const [viewAs, setViewAs] = useState("");
  const reportedId =
    slot === "gp" && (!mounted || mounted.id === "builtin-gamepad-xbox")
      ? "builtin-gamepad"
      : (mounted?.id ?? "");
  const id = slot === "gp" && viewAs ? viewAs : reportedId;
  const [loaded, setTemplate] = useState<DeviceTemplate | null>(null),
    [status, setStatus] = useState("");
  const [callout, select] = useState(""),
    [chosenView, setView] = useState("");
  const [search, setSearch] = useState(""),
    [filters, setFilters] = useState<ControlFilter[]>([]);
  const [pinned, pin] = useState("");
  const held = useHeldLayer(slot === "kb" || slot === "mo");
  const layered = slot !== "js",
    layer = layered ? held || pinned : "";
  const [selection, setSelection] = useState<{
    label: string;
    positions: { input: string; label: string }[];
  } | null>(null);
  useEffect(() => {
    if (selection)
      choose(
        selection.label,
        selection.positions.map((p) => ({
          ...p,
          input: withLayer(p.input, layer),
        })),
      );
  }, [selection, layer, choose]);
  const layerCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const [key, info] of signals.inputs) {
      const { layer } = parts(key);
      counts.set(layer, (counts.get(layer) ?? 0) + info.ids.size);
    }
    return counts;
  }, [signals]);
  const conflictLayers = useMemo(() => new Set(
    [...signals.inputs].filter(([, info]) => info.tags.has("Conflict")).map(([key]) => parts(key).layer)
  ), [signals]);
  const combosByControl = useMemo(() => {
    const result = new Map<string, Set<string>>();
    for (const [combo, info] of signals.inputs) {
      if (!info.ids.size) continue;
      const key = parts(combo).main;
      const active = result.get(key) ?? new Set<string>();
      active.add(combo);
      result.set(key, active);
    }
    return result;
  }, [signals]);
  const layers = [
    ...new Set([
      ...(slot === "gp"
        ? ["", "shoulderl"]
        : ["", "lalt", "ralt", "lctrl", "rctrl", "lshift", "rshift"]),
      ...layerCounts.keys(),
      layer,
    ]),
  ];
  const inputs = useMemo(() => {
    const names = new Map<string, string[]>();
    for (const [key, info] of signals.inputs) {
      const p = parts(key);
      if (layered && withLayer(p.main, layer) !== key) continue;
      const hits = [...(names.get(p.main) ?? []), ...info.names];
      if (hits.length) names.set(p.main, hits);
    }
    return names;
  }, [signals, layer, layered]);
  const physicalTags = useMemo(() => {
    const result = new Map<string, Set<Signal>>();
    for (const [key, info] of signals.inputs) {
      const base = parts(key).main;
      const tags = result.get(base) ?? new Set<Signal>();
      for (const t of info.tags) tags.add(t);
      result.set(base, tags);
    }
    return result;
  }, [signals]);
  const tagsFor = (key: string) =>
    (layered
      ? signals.inputs.get(withLayer(key, layer))?.tags
      : physicalTags.get(key)) ?? new Set<Signal>();
  const match = (keys: string[], label: string) =>
    filters.every((f) => keys.some((k) => matchesFilter(tagsFor(k), f))) &&
    [
      label,
      ...keys,
      ...keys.flatMap((k) => [
        inputName(k),
        ...(inputs.get(k) ?? []),
        ...(signals.inputs.get(withLayer(k, layer))?.ids ?? []),
      ]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  const toolbar = (
    <>
      {slot === "gp" && <label className="gamepad-template-picker">Diagram template
        <select value={viewAs} onChange={(e) => {
          setViewAs(e.target.value);
          select("");
          setSelection({ label: "", positions: [] });
        }}>
          <option value="">From profile · {mounted?.name || "Gamepad"}</option>
          <option value="builtin-gamepad">Gamepad</option>
          {gamepadPhotos.map((pad) => <option key={pad.id} value={pad.id}>{pad.name}</option>)}
        </select>
      </label>}
      <ControlToolbar
        filters={filters}
        toggle={(f) =>
          setFilters((old) =>
            old.includes(f) ? old.filter((v) => v !== f) : [...old, f],
          )
        }
        search={search}
        setSearch={setSearch}
      />
      {filters.includes("Discrepancies") && !gameReportAvailable && (
        <small className="report-hint">
          Showing web edits. In-game changes appear after a Windows client with
          input reporting syncs.
        </small>
      )}
      {layered && (
        <div
          className="modifier-layers"
          role="group"
          aria-label="Modifier layer"
        >
          <small>Modifier</small>
          {layers.map((k) => (
            <button
              key={k}
              data-layer={k || "none"}
              aria-pressed={layer === k}
              onClick={() => pin(k)}
            >
              {modLabel(k, id === "builtin-ps5-dualsense")} <small>{layerCounts.get(k) ?? 0}</small>
              {conflictLayers.has(k) && <b className="layer-conflict" title="Binding conflict on this layer" aria-label="Binding conflict">!</b>}
            </button>
          ))}
        </div>
      )}
    </>
  );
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
  if (slot === "kb") {
    const keyButton = (key: string, label = keyLabel(key, slot)) => {
      const combo = withLayer(key, layer),
        info = signals.inputs.get(combo),
        count = info?.ids.size ?? 0,
        tags = tagsFor(key);
      const combos = combosByControl.get(key);
      const other = !!combos && combos.size > Number(combos.has(combo));
      return (
        <button
          aria-label={label}
          title={[
            combo,
            count + " actions",
            ...tags,
            ...(info?.names ?? []),
          ].join(" · ")}
          aria-pressed={key === callout}
          data-key={key}
          data-combo={combo}
          data-count={count}
          data-heat={count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : 3}
          data-conflict={tags.has("Conflict") || undefined}
          data-game={tags.has("In game") || undefined}
          data-new={tags.has("New") || undefined}
          data-dim={!match([key], label) || undefined}
          data-mod={layer.split("+").includes(key) || undefined}
          onClick={() => {
            if (isModifier(key)) pin(pinned === key ? "" : key);
            select(key);
            setSelection({ label, positions: [{ input: key, label }] });
          }}
        >
          <span>{label}</span>
          <span className="key-foot">
            {count || ""}
            {tags.has("Conflict") && <b aria-label="Conflict">!</b>}
            {other && <i title="Also assigned on another modifier layer" />}
          </span>
        </button>
      );
    };
    return (
      <section className="keyboard-panel" aria-label="Keyboard diagram">
        {toolbar}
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
        {MOUSE.some((k) => inputs.has(k) || tagsFor(k).size > 0) && (
          <div
            className="keyboard-mouse-strip"
            aria-label="Mouse inputs assigned on Keyboard"
          >
            {MOUSE.filter((k) => inputs.has(k) || tagsFor(k).size > 0).map(
              (k) => (
                <div key={k}>{keyButton(k)}</div>
              ),
            )}
          </div>
        )}
        <div className="heat-legend" aria-label="Keyboard heat legend">
          <span data-heat="1">1 action</span>
          <span data-heat="2">2–3 actions</span>
          <span data-heat="3">4+ actions</span>
          <span data-signal="Conflict">Conflict</span>
          <span data-signal="In game">In game</span>
          <span data-signal="New">New</span>
        </div>
      </section>
    );
  }
  const template = slot === "mo" ? mousePicture : loaded;
  if (!template)
    return (
      <>
        {toolbar}
        <p>
          {status ||
            "Choose a mounted template in Windows to see its device picture."}
        </p>
      </>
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
      setSelection({
        label: c.label || c.id,
        positions: coveredInputs(c).map((input) => ({
          input,
          label:
            (c.inputs.includes(input) &&
              inputRole(c, c.inputs.indexOf(input))) ||
            inputName(input),
        })),
      });
  }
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
                setSelection({ label: "", positions: [] });
              }}
            >
              {v.label} <small>{counts.get(v.id) ?? 0}</small>
            </button>
          ))}
        </div>
      )}
      {toolbar}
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
            tone: coveredInputs(c).some((k) => tagsFor(k).has("Conflict"))
              ? "conflict"
              : coveredInputs(c).some(
                    (k) => tagsFor(k).has("New") || tagsFor(k).has("In game"),
                  )
                ? "custom"
                : coveredInputs(c).some((k) => inputs.has(k))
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
                <SignalBadges
                  tags={new Set(keys.flatMap((k) => [...tagsFor(k)]))}
                />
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
        const extra = Array.from(physicalTags.keys()).filter(
          (k) => !drawn.has(k) && (inputs.has(k) || tagsFor(k).size > 0),
        );
        return (
          extra.length > 0 && (
            <div className="extra-controls">
              <small>Not on the picture ({extra.length})</small>
              {extra.map((k) => (
                <button
                  key={k}
                  data-dim={!match([k], inputName(k)) || undefined}
                  onClick={() => {
                    select("");
                    setSelection({
                      label: inputName(k),
                      positions: [{ input: k, label: inputName(k) }],
                    });
                  }}
                >
                  {inputName(k)}
                  {inputs.get(k)?.[0] && " · " + inputs.get(k)?.[0]}{" "}
                  <SignalBadges tags={tagsFor(k)} />
                </button>
              ))}
            </div>
          )
        );
      })()}
    </section>
  );
}
