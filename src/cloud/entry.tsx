import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Session } from "@supabase/supabase-js";
import { Ico } from "../components/icons";
import { Account } from "./Account";
import { ItemDetails } from "./ItemDetails";
const Rigs = lazy(() => import("./Rigs").then((m) => ({ default: m.Rigs })));
import { cloud } from "./client";
import { checkedMapping, fileName } from "./mapping";
import { restoreBrowserCopy } from "./restore";
import {
  discover,
  download,
  getDocument,
  portable,
  publish,
  saveItem,
  type Candidate,
  type Item,
} from "./library";
import { parseTemplates, templateForFile } from "../lib/templates";
import "./library.css";
import "./workspace.css";
const LibraryFeedback = lazy(() =>
  import("../feedback/Feedback").then((m) => ({ default: m.Feedback })),
);
const LibraryStudio = lazy(() => import("./LibraryStudio"));

const formatNames: Record<Item["kind"], string> = {
  mapping: "Windows device mapping",
  controller: "Web editor controller package",
  template: "Device template · Windows and web",
  "browser-profile": "Web editor profile",
  "browser-settings": "Browser device assignments",
};
type Tab = "library" | "computers" | "community";
function Library() {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(false),
    [recovery, setRecovery] = useState(false);
  const [share, setShare] = useState(() =>
    new URLSearchParams(location.search).get("share"),
  );
  const [details, setDetails] = useState<string | null>(share);
  const [tab, setTab] = useState<Tab>(share ? "community" : "library"),
    [rows, setRows] = useState<(Item & { owner_id: string })[]>([]),
    [revision, refresh] = useState(0);
  const [notice, msg] = useState(""),
    [busy, setBusy] = useState(false),
    [candidates, setCandidates] = useState<Candidate[] | null>(null),
    [selected, select] = useState<Set<number>>(new Set());
  const [studio, setStudio] = useState<{ item: Item | null } | null>(null);
  const [rail, setRail] = useState<HTMLDivElement | null>(null);
  const [menu, openMenu] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const [publishAsk, setPublishAsk] = useState<Item | null>(null);
  const owner = session?.user.id,
    community = tab === "community";
  useEffect(() => {
    const { data } = cloud.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setReady(true);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_OUT") {
        setRecovery(false);
        setCandidates(null);
        setStudio(null);
        setRows([]);
        setPublishAsk(null);
        msg("");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let active = true;
    setRows([]);
    setPublishAsk(null);
    if (tab === "computers" || (!owner && !community)) return;
    async function read() {
      let q = cloud
        .from(community ? "mapper_publications" : "mapper_library")
        .select("id,name,kind,created_at,owner_id")
        .order("created_at", { ascending: false });
      if (!community) q = q.eq("owner_id", owner!);
      if (community && share) {
        if (!/^[a-f0-9-]{36}$/i.test(share)) {
          msg("Invalid sharing link.");
          return;
        }
        q = q.eq("id", share);
      }
      const items: (Item & { owner_id: string })[] = [];
      for (let start = 0; active; start += 100) {
        const r = await q.range(start, start + 99);
        if (!active) return;
        if (r.error) {
          msg(r.error.message);
          return;
        }
        items.push(...(r.data as typeof items));
        if (r.data.length < 100) break;
      }
      if (active) {
        setRows(items);
        if (community && share && !items.length)
          msg("This profile is no longer published.");
      }
    }
    void read();
    return () => {
      active = false;
    };
  }, [owner, tab, community, revision, share]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    msg("");
    try {
      await fn();
    } catch (e) {
      msg((e as Error).message || String(e));
    } finally {
      setBusy(false);
    }
  }
  async function documentForEditor(item: Item, publicCopy: boolean) {
    const doc = await getDocument(item.id, publicCopy);
    if (publicCopy && item.kind === "browser-profile")
      return (await import("./communityProfile")).readSharedProfile(
        doc,
        item.name,
      );
    return (await portable(doc)) as Record<string, unknown>;
  }
  async function downloadItem(item: Item) {
    const doc = await getDocument(item.id, community);
    if (
      community &&
      item.kind === "browser-profile" &&
      typeof doc.layout === "string"
    ) {
      const { exportFileName } = await import("../lib/exporter");
      return download(
        exportFileName({ format: "layout", name: item.name }),
        doc.layout,
      );
    }
    download(fileName(item.name), await portable(doc));
  }
  function navigate(t: Tab) {
    if (
      (t !== tab || studio) &&
      dirty &&
      !confirm("Discard your unsaved edits?")
    )
      return;
    if (t !== tab || share) setRows([]);
    setPublishAsk(null);
    setCandidates(null);
    setStudio(null);
    setTab(t);
    openMenu(false);
    setDetails(null);
    setShare(null);
    history.replaceState(null, "", location.pathname);
    msg("");
  }
  return (
    <>
      <header className="library-rail" data-open={menu}>
        <a className="brand" href="/">
          <Ico name="target" /> SC <b>Mapper</b>
        </a>
        <button
          className="rail-menu"
          aria-label="Navigation"
          aria-expanded={menu}
          onClick={() => openMenu(!menu)}
        >
          <Ico name="list" />
        </button>
        <div className="rail-body">
          <nav aria-label="Profile library">
            {(["library", "computers", "community"] as const).map((t) => (
              <button
                key={t}
                aria-current={t === tab ? "page" : undefined}
                onClick={() => navigate(t)}
              >
                <Ico
                  name={
                    t === "library"
                      ? "layers"
                      : t === "computers"
                        ? "devices"
                        : "share"
                  }
                />
                {t === "library"
                  ? "My library"
                  : t === "computers"
                    ? "My computers"
                    : "Community"}
              </button>
            ))}
          </nav>
          <div ref={setRail} className="rail-rig" />
          <div className="rail-footer">
            <a href="/app">Open web editor</a>
            {owner && (
              <button
                onClick={() =>
                  void run(async () => {
                    if (
                      dirty &&
                      !confirm("Discard your unsaved edits and sign out?")
                    )
                      return;
                    const { error } = await cloud.auth.signOut({
                      scope: "local",
                    });
                    if (error) throw error;
                  })
                }
              >
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>
      <main
        className={
          tab === "computers" && owner && !recovery
            ? "computer-workspace"
            : "library-page"
        }
      >
        {!ready ? (
          <p>Loading account…</p>
        ) : recovery || (!owner && !community) ? (
          <Account recover={recovery} onRecovered={() => setRecovery(false)} />
        ) : studio && owner ? (
          <Suspense fallback={<p>Opening editor…</p>}>
            <LibraryStudio
              key={owner + (studio.item?.id ?? "")}
              owner={owner}
              item={studio.item}
              setDirty={setDirty}
              close={(saved) => {
                if (!saved && dirty && !confirm("Discard your unsaved edits?"))
                  return;
                setStudio(null);
                setDirty(false);
                if (saved) {
                  refresh((v) => v + 1);
                  msg("Saved to your library.");
                }
              }}
            />
          </Suspense>
        ) : tab === "computers" && owner ? (
          <Suspense fallback={<p>Loading computers…</p>}>
            <Rigs
              rail={rail}
              onNavigate={() => openMenu(false)}
              key={owner}
              owner={owner}
              dirty={dirty}
              setDirty={setDirty}
            />
          </Suspense>
        ) : (
          <>
            <h1>{community ? "Community profiles" : "My library"}</h1>
            <p>
              {community
                ? "Download controller mappings and templates shared by other players."
                : "Private copies of your profiles and device templates."}
            </p>
            {!community && owner && (
              <div className="controls">
                <button onClick={() => setStudio({ item: null })}>
                  New device template
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const found = await discover();
                      setCandidates(found);
                      select(new Set(found.map((_, i) => i)));
                    })
                  }
                >
                  Import from this browser
                </button>
                <label className="button">
                  Upload mapping or template
                  <input
                    className="file"
                    type="file"
                    accept=".json"
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      void run(async () => {
                        if (f.size > 16000000)
                          throw new Error("Use a file smaller than 16 MB.");
                        const raw = JSON.parse(await f.text());
                        let item: Candidate;
                        if (raw?.format === "sc-mapper-device-mapping") {
                          const mapping = checkedMapping(raw);
                          item = {
                            kind: "mapping",
                            name: mapping.device.name,
                            value: mapping,
                          };
                        } else if (
                          raw?.format === "sc-keymap-shared-controller"
                        ) {
                          const { parseShared } = await import("../lib/share");
                          const c = parseShared(JSON.stringify(raw));
                          item = {
                            kind: "controller",
                            name: c.title || c.device.name || c.template.name,
                            value: { ...c },
                          };
                        } else if (
                          raw?.format === "sc-mapper-device-template" ||
                          raw?.format === "sc-mapper-device-templates"
                        ) {
                          const templates = parseTemplates(JSON.stringify(raw));
                          for (const t of templates)
                            await saveItem(owner, {
                              kind: "template",
                              name: t.name,
                              value: { ...templateForFile(t) },
                            });
                          refresh((v) => v + 1);
                          msg(
                            "Saved " +
                              templates.length +
                              " templates to your library.",
                          );
                          return;
                        } else
                          throw new Error(
                            "Choose a device mapping or device template exported by SC Mapper.",
                          );
                        await saveItem(owner, item);
                        refresh((v) => v + 1);
                        msg("Saved to your library.");
                      });
                    }}
                  />
                </label>
              </div>
            )}
            {!community && candidates && owner && (
              <section>
                <h2>Import from this browser</h2>
                <p>
                  {candidates.length
                    ? "Choose the copies to add to your account. Your existing editor data stays on this computer."
                    : "This browser has no saved SC Mapper profiles or templates."}
                </p>
                {candidates.map((c, i) => (
                  <label className="choice" key={i}>
                    <input
                      type="checkbox"
                      checked={selected.has(i)}
                      onChange={() => {
                        const next = new Set(selected);
                        if (next.has(i)) next.delete(i);
                        else next.add(i);
                        select(next);
                      }}
                    />
                    {c.name} <small>{formatNames[c.kind]}</small>
                  </label>
                ))}
                <div className="controls">
                  <button
                    disabled={busy || !selected.size}
                    onClick={() =>
                      void run(async () => {
                        let completed = 0;
                        for (const i of selected) {
                          await saveItem(owner, candidates[i]);
                          completed++;
                        }
                        refresh((v) => v + 1);
                        setCandidates(null);
                        msg("Verified " + completed + " cloud copies.");
                      })
                    }
                  >
                    Copy selected
                  </button>
                  <button disabled={busy} onClick={() => setCandidates(null)}>
                    Close
                  </button>
                </div>
              </section>
            )}
            {rows.length === 0 ? (
              <p>
                {community
                  ? "No profiles have been published yet."
                  : "Your saved profiles and templates will appear here."}
              </p>
            ) : (
              <ul className="items">
                {rows.map((r) => (
                  <li key={r.id}>
                    <span>
                      <strong>{r.name}</strong>
                      <small>
                        {community && r.kind === "browser-profile"
                          ? "Star Citizen layout · web editor and game"
                          : formatNames[r.kind]}{" "}
                        · {new Date(r.created_at).toLocaleDateString()}
                      </small>
                    </span>
                    <div className="controls">
                      <button
                        aria-expanded={details === r.id}
                        onClick={() =>
                          setDetails(details === r.id ? null : r.id)
                        }
                      >
                        Details
                      </button>
                      {!community &&
                        (r.kind === "mapping" || r.kind === "template") && (
                          <button onClick={() => setStudio({ item: r })}>
                            Edit a copy
                          </button>
                        )}
                      {community && (
                        <a href={"?share=" + encodeURIComponent(r.id)}>
                          Share link
                        </a>
                      )}
                      <button
                        disabled={busy}
                        onClick={() => void run(() => downloadItem(r))}
                      >
                        Download
                      </button>
                      {r.kind === "browser-profile" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              await restoreBrowserCopy(
                                await documentForEditor(r, community),
                              );
                              msg("A new copy is ready in the web editor.");
                            })
                          }
                        >
                          Copy to web editor
                        </button>
                      )}
                      {community && owner && r.owner_id !== owner && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              await saveItem(owner, {
                                kind: r.kind,
                                name: r.name,
                                value: await documentForEditor(r, true),
                              });
                              msg("Copied to your library.");
                            })
                          }
                        >
                          Save a copy
                        </button>
                      )}
                      {!community &&
                        (r.kind === "browser-profile" ||
                          r.kind === "mapping" ||
                          r.kind === "template" ||
                          r.kind === "controller") && (
                          <button
                            disabled={busy}
                            onClick={() => setPublishAsk(r)}
                          >
                            Publish…
                          </button>
                        )}
                      {community && r.owner_id === owner && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              const { error } = await cloud
                                .from("mapper_publications")
                                .delete()
                                .eq("id", r.id)
                                .eq("owner_id", owner);
                              if (error) throw error;
                              refresh((v) => v + 1);
                              msg("Publication removed.");
                            })
                          }
                        >
                          Unpublish
                        </button>
                      )}
                    </div>
                    {details === r.id && (
                      <ItemDetails key={r.id} item={r} published={community} />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {publishAsk && owner && (
              <section role="dialog" aria-label="Confirm publication">
                <h2>Publish {publishAsk.name}?</h2>
                <p>
                  {publishAsk.kind === "browser-profile"
                    ? "Anyone can download this layout, including its device names, bindings and tuning."
                    : "Anyone can download this copy, including its template photos."}
                  Later private changes stay private.
                </p>
                <div className="controls">
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await publish(owner, publishAsk);
                        setPublishAsk(null);
                        msg("Published to the community.");
                      })
                    }
                  >
                    Publish copy
                  </button>
                  <button onClick={() => setPublishAsk(null)}>Cancel</button>
                </div>
              </section>
            )}
          </>
        )}
        <p role="status">{busy ? "Working…" : notice}</p>
      </main>
      {owner && !recovery && (
        <div className="library-feedback">
          <Suspense fallback={null}>
            <LibraryFeedback library />
          </Suspense>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("library")!).render(<Library />);
