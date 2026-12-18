import { useEffect, useState } from "react";
import { cloud } from "./client";
import { getDocument } from "./library";
import { checkedMapping, type Mapping } from "./mapping";
import {
  deviceLabel,
  importMapping,
  effectiveGroups,
  sameBindings,
} from "./deviceWorkspace";

export default function MappingTransfer({
  owner,
  target,
  apply,
  close,
}: {
  owner: string;
  target: Mapping;
  apply: (m: Mapping) => void;
  close: () => void;
}) {
  const [items, setItems] = useState<{ id: string; name: string }[]>([]),
    [source, setSource] = useState<Mapping | null>(null);
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void cloud
      .from("mapper_library")
      .select("id,name")
      .eq("owner_id", owner)
      .eq("kind", "mapping")
      .order("name")
      .then((r) => {
        if (active) {
          if (r.error) setMessage(r.error.message);
          else setItems(r.data);
        }
      });
    return () => {
      active = false;
    };
  }, [owner]);
  async function load(read: () => Promise<unknown>) {
    setBusy(true);
    setSource(null);
    setMessage("");
    try {
      const m = checkedMapping(await read());
      importMapping(target, m, false);
      setSource(m);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function preview(merge: boolean) {
    const m = importMapping(target, source!, merge);
    const before = effectiveGroups(target),
      after = effectiveGroups(m);
    const count = [...new Set([...before.keys(), ...after.keys()])].filter(
      (id) => !sameBindings(before.get(id), after.get(id)),
    ).length;
    return (
      <button
        onClick={() => {
          apply(m);
          close();
        }}
      >
        {merge ? "Merge" : "Replace"} · {count} changed actions
        {target.optionsXml !== m.optionsXml ? " + tuning" : ""}
      </button>
    );
  }
  return (
    <section className="action-panel">
      <button className="panel-close" onClick={close}>
        Close
      </button>
      <h3>Import device mapping</h3>
      <div className="controls">
        <label>
          Mapping file
          <input
            type="file"
            accept=".json"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f)
                void load(async () => {
                  if (f.size > 3_000_000)
                    throw new Error(
                      "Choose a device mapping smaller than 3 MB.",
                    );
                  return JSON.parse(await f.text());
                });
            }}
          />
        </label>
        {!!items.length && (
          <label>
            Saved mapping
            <select
              value=""
              disabled={busy}
              onChange={(e) => {
                const id = e.target.value;
                if (id) void load(() => getDocument(id));
              }}
            >
              <option value="">Choose from My library</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {source && (
        <>
          <p>
            {deviceLabel(source)} → {deviceLabel(target)}
          </p>
          <p>
            Merge gives the imported actions and controls priority. Replace uses
            the complete imported mapping and tuning.
          </p>
          <div className="controls">
            {preview(true)}
            {preview(false)}
          </div>
        </>
      )}
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
