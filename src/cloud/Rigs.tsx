import { useEffect, useMemo, useState } from "react";
import type { FeedIndex } from "../lib/templateFeed";
import { createPortal } from "react-dom";
import { Ico } from "../components/icons";
import { cloud } from "./client";
import {
  checkedMapping,
  unpackDevice,
  type CloudDevice,
  type Mapping,
  type Rig,
} from "./mapping";
import { deviceSignals, type Signal } from "./controlSignals";
import { SignalBadges } from "./ControlToolbar";
import { DeviceEditor } from "./DeviceEditor";
import { BindingBrowser } from "./BindingBrowser";
import { deviceLabel, catalogVersion, slotKind } from "./deviceWorkspace";

export function Rigs({
  rail,
  onNavigate,
  owner,
  dirty,
  setDirty,
}: {
  rail: HTMLElement | null;
  onNavigate: () => void;
  owner: string;
  dirty: boolean;
  setDirty: (v: boolean) => void;
}) {
  const [rigs, setRigs] = useState<Rig[]>([]),
    [id, setId] = useState("");
  const [devices, setDevices] = useState<CloudDevice[]>([]),
    [key, setKey] = useState("");
  const [screen, setScreen] = useState<"device" | "devices" | "all">("device"),
    [initialAction, setInitialAction] = useState("");
  const [deviceFilter, setDeviceFilter] = useState("");
  const [epoch, refresh] = useState(0),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  const d = devices.find(
    (device) => device.rig_id === id && device.device_key === key,
  );
  const [draft, setDraft] = useState<Mapping | null>(null);
  const statuses = useMemo(() => {
    const mappings = devices.map((row) => row === d && draft ? draft : row.pending ?? row.mapping);
    return new Map(devices.map((row, index) => {
      const tags = new Set<Signal>();
      const signals = deviceSignals(mappings[index], row.mapping, row.inputReport, mappings.filter((_, i) => i !== index));
      for (const action of signals.actions.values()) {
        for (const tag of ["Conflict", "New", "In game"] as const) if (action.has(tag)) tags.add(tag);
      }
      return [row.device_key, tags] as const;
    }));
  }, [devices, d, draft]);
  function dots(x: CloudDevice) {
    const tags = statuses.get(x.device_key);
    return <>
      {tags?.has("Conflict") && <i className="device-conflict" role="img" aria-label="Binding conflict" title="Binding conflict" />}
      {(x.pending || tags?.has("New")) && <i className="device-local" role="img" aria-label={x.pending ? "Pending sync" : "New edits"} title={x.pending ? "Pending sync" : "New edits"} />}
      {tags?.has("In game") && <i className="device-game" role="img" aria-label="Changed in game" title="Changed in game" />}
    </>;
  }
  function deviceTitle(x: CloudDevice) {
    const tags = statuses.get(x.device_key);
    return [deviceLabel(x.mapping), ...(tags ?? [])].join(" · ");
  }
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
          .select("*")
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
            const device = unpackDevice(row);
            if (row.pending) checkedMapping(row.pending);
            list.push(device);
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
        const order = (slot: number) =>
          slot >= 1001 && slot <= 1003 ? slot - 1004 : slot;
        list.sort(
          (a, b) =>
            order(a.mapping.device.jsSlot) - order(b.mapping.device.jsSlot),
        );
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
  const [pictures, setPictures] = useState<Record<string, string>>({});
  useEffect(() => {
    const abort = new AbortController();
    fetch("/templates/index.json", { signal: abort.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((feed: FeedIndex | null) => {
        if (!feed || abort.signal.aborted) return;
        setPictures(
          Object.fromEntries(
            feed.templates.map((t) => [
              t.id,
              t.photos?.[0] || t.art?.url || "",
            ]),
          ),
        );
      })
      .catch(() => {
        /* Device icons also work without the photo catalog. */
      });
    return () => abort.abort();
  }, []);
  function navigate(next: typeof screen, deviceKey?: string, action = "") {
    if (next === screen && (!deviceKey || deviceKey === key) && !action) {
      onNavigate();
      return;
    }
    if (!mayLeave()) return;
    setDirty(false);
    setInitialAction(action);
    if (deviceKey) setKey(deviceKey);
    setScreen(next);
    onNavigate();
  }
  function deviceIcon(x: CloudDevice) {
    const { device } = x.mapping;
    const kind = slotKind(device.jsSlot);
    const photo =
      kind === "kb"
        ? "/device-photos/keyboard-holo.svg"
        : kind === "mo"
          ? "/device-photos/mouse-holo-main.webp"
          : pictures[device.template?.id || ""] ||
            (kind === "gp" ? pictures["builtin-gamepad"] : "");
    return (
      <span className="device-icon">
        {photo ? (
          <img src={photo} alt="" loading="lazy" />
        ) : (
          <Ico
            name={
              kind === "js"
                ? "joystick"
                : kind === "kb"
                  ? "keyboard"
                  : kind === "mo"
                    ? "mouse"
                    : "gamepad"
            }
          />
        )}
        {kind === "js" && <b>{device.jsSlot}</b>}
      </span>
    );
  }
  const refreshButton = (
    <button
      title="Refresh"
      aria-label="Refresh"
      onClick={() => {
        if (mayLeave()) refresh((n) => n + 1);
      }}
    >
      <Ico name="refresh" />
    </button>
  );
  return (
    <>
      {rail &&
        createPortal(
          <>
            {!!rigs.length && (
              <label className="rig-select">
                Computer
                <select
                  aria-label="Computer"
                  value={id}
                  onChange={(e) => {
                    if (mayLeave()) {
                      setId(e.target.value);
                      setDeviceFilter("");
                      setKey("");
                      setInitialAction("");
                      setDirty(false);
                      onNavigate();
                    }
                  }}
                >
                  {rigs.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {devices.length > 0 && (
              <nav className="device-nav" aria-label="Reported devices">
                <button
                  aria-label="All bindings"
                  aria-current={screen === "all" ? "page" : undefined}
                  onClick={() => navigate("all")}
                >
                  <Ico name="list" />
                  All binds
                </button>
                <button
                  aria-current={screen === "devices" ? "page" : undefined}
                  onClick={() => navigate("devices")}
                >
                  <Ico name="slots" />
                  Devices
                </button>
                <div className="device-links">
                  {devices.map((x) => (
                    <button
                      key={x.device_key}
                      title={deviceTitle(x)}
                      aria-label={deviceLabel(x.mapping)}
                      aria-description={deviceTitle(x)}
                      aria-current={
                        screen === "device" && x.device_key === key
                          ? "page"
                          : undefined
                      }
                      onClick={() => navigate("device", x.device_key)}
                    >
                      {deviceIcon(x)}
                      <span>{x.mapping.device.name}</span>
                      {dots(x)}
                    </button>
                  ))}
                </div>
              </nav>
            )}
          </>,
          rail,
        )}
      <h1 className={rig && devices.length ? "visually-hidden" : ""}>
        My computers
      </h1>
      {!rig && (
        <p>
          Link a computer from Settings → Profile library in SC Mapper for
          Windows.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading devices…</p>}
      {rig && !loading && !devices.length && !error && (
        <p>This computer has not reported any devices yet.</p>
      )}
      {screen !== "device" || !d ? (
        <div className="workspace-heading">
          <h2>
            {screen === "all"
              ? "All binds"
              : screen === "devices"
                ? "Devices"
                : rig?.name}
          </h2>
          {refreshButton}
        </div>
      ) : null}
      {screen === "devices" && (
        <div className="devices-overview">
          {devices.map((x) => (
            <button
              key={x.device_key}
              onClick={() => navigate("device", x.device_key)}
            >
              {deviceIcon(x)}
              <span>
                <strong>{deviceLabel(x.mapping)}</strong>
                <small>
                  {x.mapping.device.template?.name ||
                    x.mapping.device.productName}
                </small>
              </span>
              <SignalBadges tags={statuses.get(x.device_key)} />
              {x.pending && <small>Pending sync</small>}
            </button>
          ))}
        </div>
      )}
      {screen === "all" && (
        <>
          <div
            className="scope-filters"
            role="group"
            aria-label="Filter by device"
          >
            <button
              aria-pressed={!deviceFilter}
              onClick={() => setDeviceFilter("")}
            >
              All devices
            </button>
            {devices.map((x) => (
              <button
                title={deviceTitle(x)}
                aria-label={deviceLabel(x.mapping)}
                      aria-description={deviceTitle(x)}
                aria-pressed={deviceFilter === x.device_key}
                key={x.device_key}
                onClick={() =>
                  setDeviceFilter(
                    deviceFilter === x.device_key ? "" : x.device_key,
                  )
                }
              >
                {deviceIcon(x)}
                {dots(x)}
              </button>
            ))}
          </div>
          <BindingBrowser
            rigDevices={devices}
            devices={devices
              .filter((v) => !deviceFilter || v.device_key === deviceFilter)
              .map((v) => v.pending ?? v.mapping)}
            onChoose={(m, action) => {
              const match = devices.find((v) => (v.pending ?? v.mapping) === m);
              if (match) navigate("device", match.device_key, action);
            }}
          />
        </>
      )}
      {screen === "device" && d && (
        <DeviceEditor
          key={JSON.stringify([id, key, d.revision])}
          device={d}
          onDraft={setDraft}
          peers={devices
            .filter((v) => v.device_key !== key)
            .map((v) => v.pending ?? v.mapping)}
          owner={owner}
          dirty={setDirty}
          initialAction={initialAction}
          refreshControl={refreshButton}
          refresh={() => refresh((n) => n + 1)}
        />
      )}
      {rig && (
        <small className="last-report">
          {rig.name} · Last check-in {new Date(rig.last_seen).toLocaleString()}{" "}
          · Game catalog {catalogVersion}
        </small>
      )}
    </>
  );
}
