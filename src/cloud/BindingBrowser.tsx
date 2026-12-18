import {
  deviceSignals,
  type ControlSignals,
  type Signal,
} from "./controlSignals";
import { SignalBadges } from "./ControlToolbar";
import type { CloudDevice } from "./mapping";
import { useMemo, useState } from "react";
import { MAIN, NAV, NUMPAD, MOUSE } from "../lib/keyboardLayout";
import { GP_AXES, GP_BUTTONS, JS_AXES } from "../lib/capture";
import { splitCombo } from "../lib/templates";
import { normalizeCombo } from "../lib/inputs";
import type { Binding, Mapping } from "./mapping";
import {
  actions,
  actionFor,
  binding,
  bindingGroups,
  deviceLabel,
  effectiveGroups,
  factory,
  inputName,
  modes,
  sameBindings,
  setAction,
  slotKind,
  type Action,
} from "./deviceWorkspace";

export function BindingBrowser({
  devices,
  current,
  reported,
  onChoose,
  onEdit,
  control,
  picking = false,
  currentSignals,
  rigDevices,
}: {
  devices: Mapping[];
  currentSignals?: ControlSignals;
  rigDevices?: CloudDevice[];
  current?: Mapping;
  reported?: Mapping;
  control?: string;
  picking?: boolean;
  onChoose?: (m: Mapping, action: string) => void;
  onEdit?: (a: Action) => void;
}) {
  const [search, setSearch] = useState(""),
    [mapped, setMapped] = useState(!picking);
  const [shared, setShared] = useState(false),
    [changed, setChanged] = useState(false);
  const [conflicts, setConflicts] = useState(false),
    [cleared, setCleared] = useState(false);
  const [closed, setClosed] = useState(() =>
    picking
      ? new Set(Array.from(actions.values(), (a) => a.group))
      : new Set<string>(),
  );
  const scope = useMemo(
    () =>
      devices.map((m) => {
        const groups = effectiveGroups(m);
        const row = rigDevices?.find((d) => (d.pending ?? d.mapping) === m);
        const signals =
          m === current && currentSignals
            ? currentSignals
            : deviceSignals(
                m,
                row?.mapping,
                row?.inputReport,
                rigDevices
                  ?.filter((d) => d !== row)
                  .map((d) => d.pending ?? d.mapping),
              );
        return { m, groups, signals };
      }),
    [devices, current, currentSignals, rigDevices],
  );
  const before = useMemo(
    () => reported && effectiveGroups(reported),
    [reported],
  );
  const categories = useMemo(() => {
    const entries = new Map(actions);
    for (const { groups } of scope)
      for (const [id, bs] of groups)
        if (!entries.has(id)) entries.set(id, actionFor(bs[0]));
    if (before)
      for (const [id, bs] of before)
        if (!entries.has(id)) entries.set(id, actionFor(bs[0]));
    for (const { signals } of scope)
      for (const id of signals.actions.keys())
        if (!entries.has(id)) {
          const [map, name] = id.split("/");
          if (map && name)
            entries.set(id, { id, map, name, label: name, group: map });
        }
    const sections = new Map<
      string,
      {
        a: Action;
        marks: { m: Mapping; input: string }[];
        tags: Set<Signal>;
      }[]
    >();
    const query = search.trim().toLowerCase();
    for (const a of entries.values()) {
      const marks = scope.flatMap(({ m, groups }) =>
        (groups.get(a.id) ?? [])
          .filter((b) => b.input.trim())
          .map((b) => ({ m, input: b.input })),
      );
      const tags = new Set(
        scope.flatMap((s) => [...(s.signals.actions.get(a.id) ?? [])]),
      );
      const discrepancy = tags.has("New") || tags.has("In game");
      if (
        (conflicts && !tags.has("Conflict")) ||
        (cleared && !tags.has("Cleared")) ||
        (mapped && !marks.length && !discrepancy) ||
        (shared && !tags.has("Shared")) ||
        (changed && !discrepancy)
      )
        continue;
      if (control && !marks.some((b) => splitCombo(b.input).main === control))
        continue;
      if (
        query &&
        ![
          a.label,
          a.id,
          a.group,
          ...marks.flatMap((b) => [
            deviceLabel(b.m),
            inputName(b.input),
            b.input,
          ]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)
      )
        continue;
      if (!sections.has(a.group)) sections.set(a.group, []);
      sections.get(a.group)!.push({
        a,
        marks,
        tags,
      });
    }
    return sections;
  }, [
    before,
    scope,
    search,
    mapped,
    shared,
    changed,
    control,
    conflicts,
    cleared,
  ]);
  const toggle = (name: string) =>
    setClosed((old) => {
      const next = new Set(old);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  return (
    <div className="binding-browser">
      <div className="controls">
        <label>
          Find a binding
          <input
            type="search"
            placeholder="Action, control or device"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setClosed(new Set());
            }}
          />
        </label>
        <button aria-pressed={mapped} onClick={() => setMapped(!mapped)}>
          Mapped
        </button>
        <button aria-pressed={shared} onClick={() => setShared(!shared)}>
          Shared input
        </button>
        <button
          aria-pressed={conflicts}
          onClick={() => setConflicts(!conflicts)}
        >
          Conflicts
        </button>
        <button
          aria-pressed={cleared}
          onClick={() => {
            setCleared(!cleared);
            if (!cleared) setMapped(false);
          }}
        >
          Cleared
        </button>
        {(reported || rigDevices) && (
          <button
            aria-pressed={changed}
            onClick={() => {
              setChanged(!changed);
              if (!changed) setMapped(false);
            }}
          >
            Discrepancies
          </button>
        )}
        <button onClick={() => setClosed(new Set(categories.keys()))}>
          Collapse all
        </button>
        <button onClick={() => setClosed(new Set())}>Expand all</button>
      </div>
      {!categories.size && <p>No actions match these filters.</p>}
      <div className="action-groups">
        {Array.from(categories, ([group, rows]) => (
          <div key={group}>
            <button
              className="group-heading"
              aria-expanded={!closed.has(group)}
              onClick={() => toggle(group)}
            >
              {closed.has(group) ? "▸" : "▾"} {group} <span>{rows.length}</span>
              <SignalBadges tags={new Set((["Conflict", "New", "In game"] as const).filter((tag) => rows.some((row) => row.tags.has(tag))))} />
            </button>
            {!closed.has(group) &&
              rows.map(({ a, marks, tags }) => (
                <div
                  className="action-row"
                  data-conflict={tags.has("Conflict") || undefined}
                  key={a.id}
                >
                  <div>
                    {current ? (
                      <button
                        className="action-name"
                        onClick={() => onEdit?.(a)}
                      >
                        {a.label}
                      </button>
                    ) : (
                      <strong>{a.label}</strong>
                    )}
                    <SignalBadges tags={tags} />
                    <small>{a.id}</small>
                  </div>
                  <div className="input-marks">
                    {marks.map(({ m, input }, i) => (
                      <button
                        key={i}
                        onClick={() =>
                          current ? onEdit?.(a) : onChoose?.(m, a.id)
                        }
                      >
                        {inputName(input)} · {deviceLabel(m)}
                      </button>
                    ))}
                    {!marks.length &&
                      (current ? (
                        <button onClick={() => onEdit?.(a)}>Bind</button>
                      ) : (
                        <small>Unbound</small>
                      ))}
                  </div>
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Activation({
  row,
  action,
  change,
}: {
  row: Binding;
  action: Action;
  change: (b: Binding) => void;
}) {
  const shortcuts = ["", "hold", "double_tap"];
  const current = row.activation_mode || "";
  const choose = (mode: string) =>
    change({
      ...row,
      activation_mode: mode || null,
      multi_tap: mode.startsWith("double_tap") ? "2" : null,
    });
  return (
    <div
      className="controls modes"
      role="group"
      aria-label={"Activation for " + action.label}
    >
      {["Game default", "Hold", "Double tap"].map((label, i) => (
        <button
          key={label}
          aria-pressed={current === shortcuts[i]}
          title={
            i === 0
              ? "Inherit the game's activation" +
                (action.data?.mode ? " (" + action.data.mode + ")" : "")
              : undefined
          }
          onClick={() => choose(shortcuts[i])}
        >
          {label}
        </button>
      ))}
      <label>
        <span className="visually-hidden">More activation methods</span>
        <select
          value={shortcuts.includes(current) ? "" : current}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="" disabled>
            More…
          </option>
          {Array.from(new Set([...modes, current]))
            .filter((m) => !shortcuts.includes(m))
            .map((m) => (
              <option key={m} value={m}>
                {m.replaceAll("_", " ")}
              </option>
            ))}
        </select>
      </label>
      {row.multi_tap &&
        row.multi_tap !== (current.startsWith("double_tap") ? "2" : "1") && (
          <small>{row.multi_tap} taps</small>
        )}
    </div>
  );
}

export function ActionPanel({
  a,
  mapping,
  reported,
  preferred,
  update,
  close,
}: {
  a: Action;
  mapping: Mapping;
  reported: Mapping;
  preferred?: string;
  update: (m: Mapping) => void;
  close: () => void;
}) {
  const effective = effectiveGroups(mapping),
    rows = (effective.get(a.id) ?? []).filter((b) => b.input.trim());
  const old = effectiveGroups(reported).get(a.id) ?? [],
    defaults = factory(a, mapping.device.jsSlot);
  const [input, setInput] = useState(preferred || ""),
    [error, setError] = useState("");
  const [replacing, setReplacing] = useState<number | null>(null);
  const suggestions = useMemo(() => {
    const slot = slotKind(mapping.device.jsSlot);
    const keys = [...MAIN, ...NAV]
      .flatMap((row) => row.flatMap((k) => ("k" in k ? [k.k] : [])))
      .concat(NUMPAD.map((k) => k[0]));
    const choices =
      slot === "kb"
        ? keys
        : slot === "mo"
          ? MOUSE
          : slot === "gp"
            ? [...GP_BUTTONS, ...GP_AXES]
            : JS_AXES;
    return [
      ...new Set([
        ...mapping.bindings.map((b) => b.input).filter((i) => i.trim()),
        ...choices,
      ]),
    ];
  }, [mapping]);
  const explicit = bindingGroups(mapping.bindings).has(a.id);
  const write = (next: Binding[]) => {
    setError("");
    update(setAction(mapping, a, next));
  };
  function add() {
    const value = normalizeCombo(input);
    if (!/^[a-z0-9_+]{1,40}$/.test(value)) {
      setError("Enter a game input such as button32, x or lshift+space.");
      return;
    }
    if (
      rows.some((b, i) => i !== replacing && normalizeCombo(b.input) === value)
    ) {
      setError("This action already uses that input.");
      return;
    }
    write(
      replacing === null
        ? [...rows, binding(a, value)]
        : rows.map((b, i) => (i === replacing ? { ...b, input: value } : b)),
    );
    setReplacing(null);
    setInput("");
  }
  return (
    <section className="action-panel" aria-label={"Edit " + a.label}>
      <button className="panel-close" onClick={close}>
        Close
      </button>
      <small className="eyebrow">{a.group}</small>
      <h3>{a.label}</h3>
      <small>{a.id}</small>
      {!sameBindings(
        rows,
        old.filter((b) => b.input.trim()),
      ) && (
        <p>
          Windows reported{" "}
          {old
            .filter((b) => b.input.trim())
            .map((b) => inputName(b.input))
            .join(", ") || "unbound"}
          .
        </p>
      )}
      {rows.map((b, i) => (
        <div key={i} className="editable-input">
          <strong>{inputName(b.input)}</strong>{" "}
          {!explicit && <small>Game default</small>}
          <Activation
            row={b}
            action={a}
            change={(v) => write(rows.map((r, j) => (i === j ? v : r)))}
          />
          <button
            onClick={() => {
              setReplacing(i);
              setInput(b.input);
              setError("");
            }}
          >
            Change input
          </button>
          <button
            onClick={() => {
              write(rows.filter((_, j) => j !== i));
              setReplacing(null);
              setInput("");
            }}
          >
            Clear {inputName(b.input)}
          </button>
        </div>
      ))}
      <form
        className="controls"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label>
          Input
          <input
            required
            value={input}
            list="device-inputs"
            placeholder={
              slotKind(mapping.device.jsSlot) === "js"
                ? "button32, x…"
                : "Game input"
            }
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <datalist id="device-inputs">
          {suggestions.map((i) => (
            <option key={i} value={i}>
              {inputName(i)}
            </option>
          ))}
        </datalist>
        <button>
          {replacing === null ? "Add binding" : "Apply input change"}
        </button>
        {replacing !== null && (
          <button
            type="button"
            onClick={() => {
              setReplacing(null);
              setInput("");
            }}
          >
            Cancel
          </button>
        )}
      </form>
      {!!defaults.length && (
        <button
          onClick={() => {
            write(defaults);
            setReplacing(null);
            setInput("");
          }}
        >
          Restore game default ·{" "}
          {defaults.map((b) => inputName(b.input)).join(", ")}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
