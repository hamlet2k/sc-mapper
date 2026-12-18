import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  cleanTemplate,
  cloneTemplate,
  newTemplate,
  templateForFile,
  type DeviceTemplate,
} from "../lib/templates";
import type { Mapping } from "./mapping";
import { checkedMapping } from "./mapping";
import { getDocument, portable, saveItem, type Item } from "./library";
import type { FeedIndex } from "../lib/templateFeed";
import { DeviceEditor } from "./DeviceEditor";
const TemplateEditor = lazy(() =>
  import("../components/TemplateEditor").then((m) => ({
    default: m.TemplateEditor,
  })),
);

export default function LibraryStudio({
  owner,
  item,
  close,
  setDirty,
}: {
  owner: string;
  item: Item | null;
  close: (saved: boolean) => void;
  setDirty: (v: boolean) => void;
}) {
  const [mapping, setMapping] = useState<Mapping | null>(null),
    [template, setTemplate] = useState<DeviceTemplate | null>(null);
  const [catalog, setCatalog] = useState<FeedIndex["templates"]>([]),
    [error, notify] = useState(""),
    [busy, working] = useState(false);
  const saving = useRef(false);
  useEffect(() => {
    let live = true;
    async function read() {
      if (item) {
        const doc = await getDocument(item.id);
        if (item.kind === "mapping") {
          const m = checkedMapping(doc);
          if (live) setMapping(m);
        } else {
          const t = cleanTemplate(await portable(doc));
          if (live) setTemplate(t);
        }
      } else {
        const r = await fetch("/templates/index.json");
        if (!r.ok) throw new Error("Could not load built-in templates.");
        const index: FeedIndex = await r.json();
        if (live) setCatalog(index.templates);
      }
    }
    void read().catch((e) => {
      if (live) notify(e.message);
    });
    return () => {
      live = false;
    };
  }, [item]);
  useEffect(() => () => setDirty(false), [setDirty]);
  async function save(t: DeviceTemplate) {
    if (saving.current) return;
    saving.current = true;
    working(true);
    try {
      await saveItem(owner, {
        name: t.name,
        kind: "template",
        value: { ...templateForFile(t) },
      });
      close(true);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      saving.current = false;
      working(false);
    }
  }
  return (
    <>
      <div className="controls">
        <button onClick={() => close(false)}>Back to My library</button>
      </div>
      {error && (
        <p className={template ? "studio-notice" : ""} role="alert">
          {error}
        </p>
      )}
      {busy && (
        <p role="status" className="studio-notice">
          Saving the template…
        </p>
      )}
      {mapping ? (
        <DeviceEditor
          libraryMapping={mapping}
          owner={owner}
          dirty={setDirty}
          refresh={() => close(true)}
        />
      ) : template ? (
        <Suspense fallback={<p>Opening template editor…</p>}>
          <TemplateEditor
            onDirtyChange={setDirty}
            remote
            initial={template}
            describe={() => []}
            device={{ ident: { slot: template.slot } }}
            slotInstance={{ slot: template.slot, instance: 1 }}
            entriesFor={() => []}
            onSave={(t) => void save(t)}
            onCancel={() => {
              if (!saving.current) close(false);
            }}
            notify={(_, message) => notify(message)}
          />
        </Suspense>
      ) : item ? (
        <p>Opening {item.name}…</p>
      ) : (
        <>
          <h1>New device template</h1>
          <div className="controls">
            <button
              disabled={busy}
              onClick={() => setTemplate(newTemplate("js"))}
            >
              Start with a blank template
            </button>
            <label>
              Start from a built-in template
              <select
                disabled={busy}
                value=""
                onChange={async (e) => {
                  const entry = catalog.find((c) => c.id === e.target.value);
                  if (!entry) return;
                  working(true);
                  try {
                    const r = await fetch(entry.file);
                    if (!r.ok) throw new Error("Could not load this template.");
                    setTemplate(cloneTemplate(cleanTemplate(await r.json())));
                  } catch (err) {
                    notify((err as Error).message);
                  } finally {
                    working(false);
                  }
                }}
              >
                <option value="">Choose a device</option>
                {catalog.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
    </>
  );
}
