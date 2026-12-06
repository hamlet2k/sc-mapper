import { useEffect, useState } from "react";
import { cloud } from "./client";
import { checkedMapping, type CloudDevice, type Rig } from "./mapping";
import { DeviceEditor } from "./DeviceEditor";
import { BindingBrowser } from "./BindingBrowser";
import { deviceLabel, catalogVersion } from "./deviceWorkspace";

export function Rigs({
  owner,
  dirty,
  setDirty,
}: {
  owner: string;
  dirty: boolean;
  setDirty: (v: boolean) => void;
}) {
  const [rigs, setRigs] = useState<Rig[]>([]),
    [id, setId] = useState("");
  const [devices, setDevices] = useState<CloudDevice[]>([]),
    [key, setKey] = useState("");
  const [all, setAll] = useState(false),
    [initialAction, setInitialAction] = useState("");
  const [epoch, refresh] = useState(0),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  const d = devices.find(
    (device) => device.rig_id === id && device.device_key === key,
  );
  function mayLeave() {
    return !dirty || confirm("Discard the unqueued edits on this device?");
  }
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
    setError("");
    setLoading(!!id);
    async function read() {
      const list: CloudDevice[] = [];
      let invalid = 0;
      for (let offset = 0; live; offset += 25) {
        const r = await cloud
          .from("mapper_devices")
          .select(
            "rig_id, device_key, revision, mapping, content_hash, pending, base_hash",
          )
          .eq("owner_id", owner)
          .eq("rig_id", id)
          .order("device_key")
          .range(offset, offset + 24);
        if (!live) return;
        if (r.error) {
          setError(r.error.message);
          setLoading(false);
          return;
        }
        for (const row of r.data as CloudDevice[]) {
          try {
            checkedMapping(row.mapping);
            if (row.pending) checkedMapping(row.pending);
            list.push(row);
          } catch {
            invalid++;
          }
        }
        if (r.data.length < 25) break;
      }
      if (live) {
        if (invalid)
          setError(
            invalid +
              " device snapshots could not be read. Refresh after syncing Windows.",
          );
        list.sort((a, b) => a.mapping.device.jsSlot - b.mapping.device.jsSlot);
        setDevices(list);
        setKey((old) =>
          list.some((x) => x.device_key === old)
            ? old
            : list[0]?.device_key || "",
        );
        setLoading(false);
      }
    }
    if (id) void read();
    return () => {
      live = false;
    };
  }, [id, owner, epoch]);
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
              onChange={(e) => {
                if (mayLeave()) {
                  setId(e.target.value);
                  setKey("");
                  setInitialAction("");
                }
              }}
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
              onChange={(e) => {
                if (mayLeave()) {
                  setKey(e.target.value);
                  setAll(false);
                  setInitialAction("");
                }
              }}
            >
              {devices.map((x) => (
                <option key={x.device_key} value={x.device_key}>
                  {deviceLabel(x.mapping)}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              if (mayLeave()) refresh((n) => n + 1);
            }}
          >
            Refresh
          </button>
          {!!devices.length && (
            <button
              aria-pressed={all}
              onClick={() => {
                if (mayLeave()) setAll(!all);
              }}
            >
              All bindings
            </button>
          )}
        </div>
      )}
      {rig && (
        <p>
          Last check-in {new Date(rig.last_seen).toLocaleString()} · Game
          catalog {catalogVersion}
        </p>
      )}
      {loading && <p role="status">Loading devices…</p>}
      {rig && !loading && !error && !devices.length && (
        <p>This computer has not reported any devices yet.</p>
      )}
      {all && devices.some((v) => v.pending) && (
        <p>
          The list includes queued web edits. Open a device to compare it with
          Windows.
        </p>
      )}
      {all ? (
        <BindingBrowser
          devices={devices.map((v) => v.pending ?? v.mapping)}
          onChoose={(m, action) => {
            const match = devices.find((v) => (v.pending ?? v.mapping) === m);
            if (match) {
              setInitialAction(action);
              setKey(match.device_key);
              setAll(false);
            }
          }}
        />
      ) : (
        d && (
          <DeviceEditor
            key={JSON.stringify([id, key, d.revision])}
            device={d}
            owner={owner}
            dirty={setDirty}
            initialAction={initialAction}
            refresh={() => refresh((n) => n + 1)}
          />
        )
      )}
    </>
  );
}
