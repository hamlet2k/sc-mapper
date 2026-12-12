import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { Ico } from "../components/icons";
import { normalizeCombo } from "../lib/inputs";
import { deviceSignals, parts, type Signal } from "./controlSignals";
import { SignalBadges } from "./ControlToolbar";
import { cloud } from "./client";
import { download, saveItem } from "./library";
import {
  checkedMapping,
  fileName,
  type CloudDevice,
  type Mapping,
} from "./mapping";
import {
  actions,
  actionFor,
  axisTree,
  clearDevice,
  deviceLabel,
  effectiveGroups,
  factory,
  inputName,
  restoreDevice,
  type Action,
} from "./deviceWorkspace";
import { ActionPanel, BindingBrowser } from "./BindingBrowser";
import { MappingChanges } from "./MappingChanges";
import MappingTransfer from "./MappingTransfer";
const Diagram = lazy(() => import("./DeviceDiagram"));
const Curves = lazy(() => import("./Curves"));
type History = { before: Mapping[]; now: Mapping; after: Mapping[] };

export function DeviceEditor({
  device: d,
  owner,
  refresh,
  dirty,
  initialAction,
  libraryMapping,
  refreshControl,
  peers,
  onDraft,
}: {
  device?: CloudDevice;
  peers?: Mapping[];
  onDraft?: (draft: Mapping | null) => void;
  refreshControl?: ReactNode;
  libraryMapping?: Mapping;
  owner: string;
  refresh: () => void;
  dirty: (value: boolean) => void;
  initialAction?: string;
}) {
  const reported = d?.mapping ?? libraryMapping!;
  const initial = d?.pending || reported;
  const [h, set] = useState<History>({ before: [], now: initial, after: [] }),
    m = h.now;
  const [section, show] = useState<
    "Bindings" | "Diagram" | "Curves and inversion"
  >(
    initialAction || (!m.device.template && m.device.jsSlot < 1001)
      ? "Bindings"
      : "Diagram",
  );
  const [selected, select] = useState<Action | null>(
    () =>
      actions.get(initialAction || "") ??
      (initialAction
        ? m.bindings
            .filter((b) => b.actionmap + "/" + b.action === initialAction)
            .map(actionFor)[0]
        : null) ??
      null,
  );
  const [callout, setCallout] = useState<{
    name: string;
    positions: { input: string; label: string }[];
  }>({ name: "", positions: [] });
  const [control, setControl] = useState(""),
    [picker, pick] = useState(false),
    [loading, load] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (picker) modal.current?.showModal();
    else modal.current?.close();
  }, [picker]);
  const [status, notify] = useState(""),
    [busy, working] = useState(false);
  const conflict = !!d?.pending && d.base_hash !== d.content_hash;
  const modified =
    m.optionsXml !== initial.optionsXml ||
    JSON.stringify(m.bindings) !== JSON.stringify(initial.bindings);
  useEffect(() => {
    dirty(modified);
    return () => dirty(false);
  }, [modified, dirty]);
  useEffect(() => {
    onDraft?.(modified ? m : null);
    return () => onDraft?.(null);
  }, [onDraft, modified, m]);
  const update = (value: Mapping) => {
    if (
      value.optionsXml === m.optionsXml &&
      JSON.stringify(value.bindings) === JSON.stringify(m.bindings)
    )
      return;
    set({ before: [...h.before.slice(-39), m], now: value, after: [] });
    notify("");
  };
  const undo = useCallback(
    () =>
      set((v) =>
        v.before.length
          ? {
              before: v.before.slice(0, -1),
              now: v.before.at(-1)!,
              after: [v.now, ...v.after],
            }
          : v,
      ),
    [],
  );
  const redo = useCallback(
    () =>
      set((v) =>
        v.after.length
          ? {
              before: [...v.before, v.now],
              now: v.after[0],
              after: v.after.slice(1),
            }
          : v,
      ),
    [],
  );
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        busy ||
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== "z" ||
        (e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [busy, undo, redo]);
  const devices = useMemo(() => [m], [m]);
  const pickerDevices = useMemo(() => [m, ...(peers ?? [])], [m, peers]);
  const otherInputs = useMemo(() => {
    if (!selected) return [];
    return (peers ?? []).flatMap((p) =>
      (effectiveGroups(p).get(selected.id) ?? [])
        .filter((b) => b.input.trim())
        .map((b) => inputName(b.input) + " · " + deviceLabel(p)),
    );
  }, [peers, selected]);
  const active = useMemo(
    () =>
      [...effectiveGroups(m).values()].flatMap((bs) =>
        bs.filter((b) => b.input.trim()),
      ),
    [m],
  );
  const canRestore = useMemo(
    () => [...actions.values()].some((a) => factory(a, m.device.jsSlot).length),
    [m.device.jsSlot],
  );
  async function submit(pending: Mapping | null) {
    if (!d) return;
    working(true);
    notify("");
    try {
      if (pending) checkedMapping(pending);
      const r = await cloud
        .from("mapper_devices")
        .update({
          pending: pending && {
            ...pending,
            device: d.mapping.device,
            savedAt: new Date().toISOString(),
          },
          base_hash: pending ? d.content_hash : null,
        })
        .eq("owner_id", owner)
        .eq("rig_id", d.rig_id)
        .eq("device_key", d.device_key)
        .eq("revision", d.revision)
        .select("revision");
      if (r.error) throw r.error;
      if (!r.data.length)
        throw new Error(
          "Windows has a newer revision. Download your draft, then refresh to review the latest mapping.",
        );
      dirty(false);
      refresh();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      working(false);
    }
  }
  const signals = useMemo(
    () => deviceSignals(m, reported, d?.inputReport, peers),
    [m, reported, d?.inputReport, peers],
  );
  const atControl = (input: string) =>
    !!control &&
    (m.device.jsSlot >= 1001
      ? normalizeCombo(input) === normalizeCombo(control)
      : parts(input).main === control);
  const boundHere = new Map<
    string,
    { action: ReturnType<typeof actionFor>; tags: Set<Signal> }
  >();
  for (const binding of active.filter((b) => atControl(b.input))) {
    const action = actionFor(binding);
    const row = boundHere.get(action.id) ?? { action, tags: new Set<Signal>() };
    for (const tag of signals.inputs
      .get(normalizeCombo(binding.input))
      ?.actionTags.get(action.id) ?? [])
      row.tags.add(tag);
    boundHere.set(action.id, row);
  }
  const keyboardActions = signals.keyboardMouse.get(
    normalizeCombo(control || ""),
  );
  const gameChanges = new Set(
    d?.inputReport?.game
      .filter((change) => atControl(change.input))
      .flatMap((change) => change.actions),
  );
  const focus = useCallback(
    (name: string, positions: typeof callout.positions) => {
      setCallout({ name, positions });
      setControl(positions[0]?.input ?? "");
      select(null);
      pick(false);
      if (name && window.matchMedia("(max-width: 820px)").matches)
        requestAnimationFrame(() =>
          document
            .querySelector(".control-inspector")
            ?.scrollIntoView({ block: "start" }),
        );
    },
    [],
  );
  const pickerButton = (
    <button
      className="add-binding"
      onClick={() => {
        pick(!picker);
        select(null);
      }}
    >
      <Ico name={picker ? "close" : "plus"} />
      {picker ? "Close action picker" : "Add a new binding"}
    </button>
  );
  return (
    <section className="device-workspace">
      <fieldset className="workspace-fields" disabled={busy}>
        <div className="workspace-heading">
          <div>
            <h2 aria-label={deviceLabel(m)}>
              {m.device.jsSlot < 1000 && (
                <span className="slot-tag">JS{m.device.jsSlot}</span>
              )}
              {m.device.name}
            </h2>
            <small className="device-meta">
              {[m.device.vidPid, m.device.template?.name]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
          <div className="heading-actions">
            {refreshControl}
            {d && (
              <button
                className="primary"
                disabled={!modified && !conflict}
                onClick={() => void submit(m)}
              >
                <Ico name="export" />
                {conflict
                  ? "Queue reviewed mapping"
                  : "Queue for this computer"}
              </button>
            )}
            <details
              className="mapping-menu"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  e.currentTarget.open = false;
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.currentTarget.open = false;
                  e.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary aria-label="Mapping tools" title="Mapping tools">
                <Ico name="more" />
              </summary>
              <div
                onClick={(e) => {
                  const menu = e.currentTarget.closest("details");
                  if (menu) menu.open = false;
                }}
              >
                <button onClick={() => load(!loading)} aria-expanded={loading}>
                  <Ico name="import" />
                  Import mapping
                </button>
                <button
                  onClick={() => {
                    try {
                      checkedMapping(m);
                      download(fileName(m.device.name), {
                        ...m,
                        savedAt: new Date().toISOString(),
                      });
                    } catch (e) {
                      notify((e as Error).message);
                    }
                  }}
                >
                  <Ico name="export" />
                  Download mapping
                </button>
                <button
                  onClick={async () => {
                    working(true);
                    try {
                      checkedMapping(m);
                      await saveItem(owner, {
                        name: m.device.name,
                        kind: "mapping",
                        value: m,
                      });
                      notify("Saved to your library.");
                      if (!d) {
                        dirty(false);
                        refresh();
                      }
                    } catch (e) {
                      notify((e as Error).message);
                    } finally {
                      working(false);
                    }
                  }}
                >
                  <Ico name="copy" />
                  Save a library copy
                </button>
                <button onClick={() => window.print()}>
                  <Ico name="print" />
                  Print bindings
                </button>
              </div>
            </details>
          </div>
        </div>
        <div className="sync-line">
          <span role="status">
            {conflict
              ? "Conflict: Windows changed after this edit was queued."
              : busy
                ? "Saving…"
                : modified
                  ? d
                    ? "Unqueued edits."
                    : "Unsaved edits."
                  : d?.pending
                    ? "Pending sync with this computer."
                    : d
                      ? "Last reported by the desktop."
                      : "Private library copy."}
          </span>
          {modified && conflict && <span>Unqueued edits.</span>}
          {d?.pending && (
            <button
              onClick={() => {
                if (
                  confirm(
                    "Discard the queued mapping and return to the latest Windows copy?",
                  )
                )
                  void submit(null);
              }}
            >
              Discard queued edit
            </button>
          )}
        </div>
        {d && (
          <MappingChanges
            current={m}
            reported={reported}
            update={update}
            conflict={conflict}
          />
        )}
        {loading && (
          <MappingTransfer
            target={m}
            owner={owner}
            apply={update}
            close={() => load(false)}
          />
        )}
        <div className="device-tabs">
          <button
            aria-pressed={section !== "Curves and inversion"}
            onClick={() => {
              if (section === "Curves and inversion") show("Diagram");
            }}
          >
            <Ico name="joystick" />
            Buttons
          </button>
          {axisTree(m.device.jsSlot) && (
            <button
              aria-label="Curves and inversion"
              aria-pressed={section === "Curves and inversion"}
              onClick={() => show("Curves and inversion")}
            >
              <Ico name="curve" />
              Curves
            </button>
          )}
          <div className="tab-tools">
            <button
              title="Undo"
              aria-label="Undo"
              disabled={!h.before.length}
              onClick={undo}
            >
              <Ico name="undo" />
            </button>
            <button
              title="Redo"
              aria-label="Redo"
              disabled={!h.after.length}
              onClick={redo}
            >
              <Ico name="undo" style={{ transform: "scaleX(-1)" }} />
            </button>
            {section !== "Curves and inversion" && (
              <>
                <button
                  aria-label="Clear mappings"
                  title="Clear mappings"
                  disabled={!active.length}
                  onClick={() => {
                    if (
                      confirm("Clear all bindings on " + deviceLabel(m) + "?")
                    )
                      update(clearDevice(m));
                  }}
                >
                  <Ico name="trash" />
                </button>
                {canRestore && (
                  <button
                    aria-label="Reset bindings to game defaults"
                    title="Reset bindings to game defaults"
                    onClick={() => {
                      if (
                        confirm(
                          "Restore the factory bindings on " +
                            deviceLabel(m) +
                            "?",
                        )
                      )
                        update(restoreDevice(m));
                    }}
                  >
                    <Ico name="reset" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        {section === "Curves and inversion" ? (
          <Suspense fallback={<p>Loading curves…</p>}>
            <Curves mapping={m} update={update} />
          </Suspense>
        ) : (
          <div className="device-columns">
            <div className="device-content">
              <div className="view-tools">
                <button
                  title="Diagram"
                  aria-label="Diagram"
                  aria-pressed={section === "Diagram"}
                  onClick={() => {
                    show("Diagram");
                    pick(false);
                  }}
                >
                  <Ico name="image" />
                </button>
                <button
                  title="Binding list"
                  aria-label="Binding list"
                  aria-pressed={section === "Bindings"}
                  onClick={() => {
                    show("Bindings");
                    pick(false);
                  }}
                >
                  <Ico name="list" />
                </button>
              </div>
              {section === "Diagram" ? (
                <Suspense fallback={<p>Loading device picture…</p>}>
                  <Diagram
                    owner={owner}
                    mapping={m}
                    signals={signals}
                    gameReportAvailable={!!d?.inputReport}
                    choose={focus}
                  />
                </Suspense>
              ) : (
                <BindingBrowser
                  currentSignals={signals}
                  devices={devices}
                  current={m}
                  reported={reported}
                  onEdit={(a) => {
                    focus("", []);
                    select(a);
                  }}
                />
              )}
            </div>
            <aside className="control-inspector" aria-label="Binding inspector">
              {callout.name && (
                <>
                  <h3>{callout.name}</h3>
                  <div className="position-choices">
                    {callout.positions.map((pos) => (
                      <button
                        aria-pressed={control === pos.input}
                        key={pos.input}
                        onClick={() => {
                          setControl(pos.input);
                          select(null);
                          pick(false);
                        }}
                      >
                        {pos.label}
                        {pos.label !== inputName(pos.input) &&
                          " · " + inputName(pos.input)}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {selected ? (
                <ActionPanel
                  key={selected.id + control}
                  a={selected}
                  mapping={m}
                  reported={reported}
                  preferred={control}
                  update={update}
                  close={() => select(null)}
                />
              ) : (
                [...boundHere.values()].map(({ action: a, tags }) => (
                  <button
                    className="bound-card"
                    key={a.id}
                    onClick={() => select(a)}
                  >
                    <small className="eyebrow">{a.group}</small>
                    <strong>
                      {a.label} <SignalBadges tags={tags} />
                    </strong>
                    <small>{a.id}</small>
                  </button>
                ))
              )}
              {!selected && !boundHere.size && !keyboardActions?.size && (
                <p>
                  {control
                    ? "No actions bound to " + inputName(control) + "."
                    : section === "Diagram"
                      ? "Select a control on the picture to see and change its bindings."
                      : "Select an action to see and change its bindings."}
                </p>
              )}
              {!selected && !!keyboardActions?.size && (
                <div className="other-inputs">
                  <small>Assigned on Keyboard</small>
                  {[...keyboardActions].map(([id, label]) => (
                    <small key={id}>
                      {label}{" "}
                      <SignalBadges
                        tags={signals.inputs
                          .get(normalizeCombo(control || ""))
                          ?.actionTags.get(id)}
                      />
                    </small>
                  ))}
                </div>
              )}
              {!selected && gameChanges.size > 0 && (
                <div className="other-inputs">
                  <small>Changed in game</small>
                  {[...gameChanges].map((id) => (
                    <small key={id}>{actions.get(id)?.label ?? id}</small>
                  ))}
                </div>
              )}
              {otherInputs.length > 0 && (
                <div className="other-inputs">
                  <small>Also bound on</small>
                  {[...new Set(otherInputs)].map((v) => (
                    <small key={v}>{v}</small>
                  ))}
                </div>
              )}
              {pickerButton}
            </aside>
          </div>
        )}
        <dialog
          ref={modal}
          className="action-picker"
          aria-labelledby="action-picker-title"
          onCancel={() => pick(false)}
        >
          {picker && (
            <>
              <div className="workspace-heading">
                <h2 id="action-picker-title">Add a new binding</h2>
                <button
                  aria-label="Close action picker"
                  onClick={() => pick(false)}
                >
                  <Ico name="close" />
                </button>
              </div>
              <BindingBrowser
                currentSignals={signals}
                picking
                devices={pickerDevices}
                current={m}
                reported={reported}
                onEdit={(a) => {
                  select(a);
                  pick(false);
                }}
              />
            </>
          )}
        </dialog>
      </fieldset>
      <p role="status">{status}</p>
      <div className="print-bindings">
        <h2>{deviceLabel(m)}</h2>
        {active.length ? (
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Action</th>
                <th>Input</th>
                <th>Activation</th>
              </tr>
            </thead>
            <tbody>
              {active.map((b, i) => {
                const a = actionFor(b);
                return (
                  <tr key={i}>
                    <td>{a.group}</td>
                    <td>{a.label}</td>
                    <td>{inputName(b.input)}</td>
                    <td>{b.activation_mode || "Game default"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          "No active bindings"
        )}
      </div>
    </section>
  );
}
