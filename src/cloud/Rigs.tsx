import { useEffect, useState } from "react";
import { cloud } from "./client";
import {
  checkedMapping,
  type Rig,
  type CloudDevice,
  type Binding,
  type Mapping,
} from "./mapping";
import { saveItem } from "./library";
import defaults from "../data/defaults.json";

const actions = defaults.maps.flatMap((m) =>
  m.actions.map((a) => ({
    map: m.name,
    action: a.name,
    label: a.label || a.name,
  })),
);
type DeviceSummary = { device_key: string; name: string; slot: string };
export function Rigs({ owner }: { owner: string }) {
  const [rigs, setRigs] = useState<Rig[]>([]),
    [id, setId] = useState(""),
    [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [d, setDevice] = useState<CloudDevice | null>(null);
  const [key, setKey] = useState(""),
    [epoch, refresh] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    void cloud
      .from("mapper_rigs")
      .select("id,name,last_seen")
      .eq("owner_id", owner)
      .order("name")
      .then((r) => {
        if (!live) return;
        if (r.error) {
          setError(r.error.message);
          return;
        }
        const list = r.data as Rig[];
        setRigs(list);
        setId((p) => (list.some((x) => x.id === p) ? p : list[0]?.id || ""));
      });
    return () => {
      live = false;
    };
  }, [owner, epoch]);
  useEffect(() => {
    let live = true;
    setDevices([]);
    if (id)
      void cloud
        .from("mapper_devices")
        .select(
          "device_key,name:mapping->device->>name,slot:mapping->device->>jsSlot",
        )
        .eq("rig_id", id)
        .eq("owner_id", owner)
        .then((r) => {
          if (!live) return;
          if (r.error) {
            setError(r.error.message);
            return;
          }
          const list = (r.data as DeviceSummary[]).sort(
            (a, b) => Number(a.slot) - Number(b.slot),
          );
          setDevices(list);
          setKey((p) =>
            list.some((x) => x.device_key === p)
              ? p
              : list[0]?.device_key || "",
          );
        });
    return () => {
      live = false;
    };
  }, [id, owner, epoch]);
  useEffect(() => {
    let active = true;
    setDevice(null);
    if (id && key)
      void cloud
        .from("mapper_devices")
        .select("*")
        .eq("owner_id", owner)
        .eq("rig_id", id)
        .eq("device_key", key)
        .maybeSingle()
        .then((r) => {
          if (!active) return;
          if (r.error) setError(r.error.message);
          else setDevice(r.data as CloudDevice | null);
        });
    return () => {
      active = false;
    };
  }, [owner, id, key, epoch]);
  const rig = rigs.find((r) => r.id === id);
  return (
    <>
      <h1>My computers</h1>
      <p>
        Link a computer from Settings → Profile library in SC Mapper for
        Windows.
      </p>
      {error && <p role="alert">{error}</p>}
      {rigs.length > 0 && (
        <div className="controls">
          <label>
            Computer
            <select
              aria-label="Computer"
              value={id}
              onChange={(e) => setId(e.target.value)}
            >
              {rigs.map((r) => (
                <option value={r.id} key={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Device
            <select
              aria-label="Device"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            >
              {devices.map((x) => (
                <option key={x.device_key} value={x.device_key}>
                  {x.name}
                  {Number(x.slot) > 0 && Number(x.slot) < 1000
                    ? " (JS" + x.slot + ")"
                    : ""}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => refresh((n) => n + 1)}>Refresh</button>
        </div>
      )}
      {rig && <p>Last check-in {new Date(rig.last_seen).toLocaleString()}</p>}
      {d && d.rig_id === id && d.device_key === key && (
        <DeviceEditor
          key={id + key + ":" + d.revision}
          device={d}
          owner={owner}
          refresh={() => refresh((n) => n + 1)}
        />
      )}
    </>
  );
}
function DeviceEditor({
  device: d,
  owner,
  refresh,
}: {
  device: CloudDevice;
  owner: string;
  refresh: () => void;
}) {
  const [draft, set] = useState<Mapping>(() =>
    structuredClone(d.pending || d.mapping),
  );
  const [action, setAction] = useState(""),
    [input, setInput] = useState(""),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const conflict = !!d.pending && d.base_hash !== d.content_hash;
  async function submit(pending: Mapping | null) {
    setBusy(true);
    try {
      if (pending) checkedMapping(pending);
      const { data, error } = await cloud
        .from("mapper_devices")
        .update({ pending, base_hash: pending ? d.content_hash : null })
        .eq("rig_id", d.rig_id)
        .eq("device_key", d.device_key)
        .eq("revision", d.revision)
        .select("revision");
      if (error) throw error;
      if (!data.length)
        throw new Error(
          "The desktop profile changed. Refresh and review the latest bindings.",
        );
      refresh();
    } catch (e) {
      setStatus(
        e instanceof Error ? e.message : String((e as Error).message || e),
      );
    } finally {
      setBusy(false);
    }
  }
  const filtered = draft.bindings
    .map((b, i) => ({ b, i }))
    .filter(({ b }) =>
      (b.actionmap + " " + b.action + " " + b.input)
        .toLowerCase()
        .includes(search.toLowerCase()),
    );
  const bind = (list: Binding[]) => set({ ...draft, bindings: list });
  return (
    <section>
      <h2>{draft.device.name}</h2>
      <p>
        {conflict
          ? "Conflict: the desktop also changed this mapping. Review both versions before replacing the desktop copy."
          : d.pending
            ? "Pending sync with this computer."
            : "Last reported by the desktop."}
      </p>
      {conflict && (
        <details>
          <summary>Current desktop bindings</summary>
          <ul>
            {d.mapping.bindings.map((b, i) => (
              <li key={i}>
                {b.actionmap} / {b.action} · {b.input.trim() || "Unbound"}
              </li>
            ))}
          </ul>
        </details>
      )}
      <label>
        Find a binding
        <input value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <div className="bindings">
        {filtered.map(({ b, i }) => (
          <label key={i}>
            <span>
              {b.action}
              <small>{b.actionmap}</small>
            </span>
            <input
              aria-label={"Input for " + b.action}
              value={b.input.trim()}
              placeholder="Unbound"
              onChange={(e) =>
                bind(
                  draft.bindings.map((old, j) =>
                    i === j
                      ? { ...old, input: e.target.value.trim() || " " }
                      : old,
                  ),
                )
              }
            />
          </label>
        ))}
      </div>
      <form
        className="controls"
        onSubmit={(e) => {
          e.preventDefault();
          const a = actions.find((v) => v.map + "/" + v.action === action);
          if (!a) return;
          bind([
            ...draft.bindings,
            {
              actionmap: a.map,
              action: a.action,
              input: input.trim(),
              activation_mode: null,
              multi_tap: null,
            },
          ]);
          setAction("");
          setInput("");
        }}
      >
        <label>
          Action
          <input
            list="game-actions"
            required
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
          <datalist id="game-actions">
            {actions.map((a) => (
              <option
                key={a.map + "/" + a.action}
                value={a.map + "/" + a.action}
              >
                {a.label}
              </option>
            ))}
          </datalist>
        </label>
        <label>
          Input
          <input
            placeholder="button32"
            required
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <button>Add binding</button>
      </form>
      <div className="controls">
        <button disabled={busy} onClick={() => void submit(draft)}>
          {conflict ? "Queue reviewed mapping" : "Queue for this computer"}
        </button>
        {d.pending && (
          <button disabled={busy} onClick={() => void submit(null)}>
            Discard queued edit
          </button>
        )}
        <button
          disabled={busy}
          onClick={async () => {
            try {
              checkedMapping(draft);
              await saveItem(owner, {
                name: draft.device.name,
                kind: "mapping",
                value: draft,
              });
              setStatus("Saved to your library.");
            } catch (e) {
              setStatus((e as Error).message);
            }
          }}
        >
          Save a library copy
        </button>
      </div>
      <p role="status">{status}</p>
    </section>
  );
}
