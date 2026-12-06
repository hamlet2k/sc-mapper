import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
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
}: {
  device?: CloudDevice;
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
  >("Bindings");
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
  const [control, setControl] = useState(""),
    [picker, pick] = useState(false),
    [loading, load] = useState(false);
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
  return (
    <section className="device-workspace">
      <h2>{deviceLabel(m)}</h2>
      <p role="status">
        {conflict
          ? "Conflict: Windows changed after this edit was queued."
          : d?.pending
            ? "Pending sync with this computer."
            : d
              ? "Last reported by the desktop."
              : "Private library copy."}{" "}
        {modified ? "Unqueued edits." : ""}
      </p>
      <fieldset className="workspace-fields" disabled={busy}>
        {d && (
          <MappingChanges
            current={m}
            reported={reported}
            update={update}
            conflict={conflict}
          />
        )}
        <div className="controls">
          {d && (
            <button
              className="primary"
              disabled={!modified && !conflict}
              onClick={() => void submit(m)}
            >
              {conflict ? "Queue reviewed mapping" : "Queue for this computer"}
            </button>
          )}
          <button disabled={!h.before.length} onClick={undo}>
            Undo
          </button>
          <button disabled={!h.after.length} onClick={redo}>
            Redo
          </button>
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
        <div className="controls">
          <button onClick={() => load(!loading)} aria-expanded={loading}>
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
            Save a library copy
          </button>
          <button onClick={() => window.print()}>Print bindings</button>
        </div>
        {loading && (
          <MappingTransfer
            target={m}
            owner={owner}
            apply={update}
            close={() => load(false)}
          />
        )}
        <div className="controls section-tabs">
          {(["Bindings", "Diagram", "Curves and inversion"] as const)
            .filter(
              (s) => s !== "Curves and inversion" || axisTree(m.device.jsSlot),
            )
            .map((s) => (
              <button
                aria-pressed={section === s}
                key={s}
                onClick={() => {
                  show(s);
                  setControl("");
                  select(null);
                  pick(false);
                }}
              >
                {s}
              </button>
            ))}
        </div>
        <Suspense fallback={<p>Loading controls…</p>}>
          {section === "Curves and inversion" && (
            <Curves mapping={m} update={update} />
          )}
          {section === "Diagram" && (
            <Diagram
              owner={owner}
              mapping={m}
              choose={(k) => {
                setControl(k);
                pick(false);
                select(null);
                show("Bindings");
              }}
            />
          )}
        </Suspense>
        {section === "Bindings" && (
          <>
            <div className="controls">
              <button
                onClick={() => {
                  pick(!picker);
                  select(null);
                }}
              >
                {picker ? "Close action picker" : "＋ Add a new binding"}
              </button>
              {control && (
                <button onClick={() => setControl("")}>
                  Clear filter · {inputName(control)} ×
                </button>
              )}
              <button
                disabled={!active.length}
                onClick={() => {
                  if (confirm("Clear all bindings on " + deviceLabel(m) + "?"))
                    update(clearDevice(m));
                }}
              >
                Clear mappings
              </button>
              {canRestore && (
                <button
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
                  Reset bindings to game defaults
                </button>
              )}
            </div>
            {selected && (
              <ActionPanel
                key={selected.id + control}
                a={selected}
                mapping={m}
                reported={reported}
                preferred={control}
                update={update}
                close={() => select(null)}
              />
            )}
            <BindingBrowser
              key={picker ? "picker" : "list"}
              picking={picker}
              devices={devices}
              current={m}
              reported={reported}
              control={picker ? undefined : control}
              onEdit={(a) => {
                select(a);
                pick(false);
                requestAnimationFrame(() =>
                  document
                    .querySelector(".action-panel[aria-label]")
                    ?.scrollIntoView({ block: "nearest" }),
                );
              }}
            />
          </>
        )}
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
