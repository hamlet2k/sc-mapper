import { useEffect, useState } from "react";
import { getDocument, type Item } from "./library";

export function ItemDetails({
  item,
  published,
}: {
  item: Item;
  published: boolean;
}) {
  const [document, setDocument] = useState<Record<string, unknown> | null>(
    null,
  );
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    getDocument(item.id, published)
      .then((d) => {
        if (current) setDocument(d);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [item.id, published]);
  if (error) return <p role="alert">{error}</p>;
  if (!document) return <p role="status">Loading details…</p>;
  const bindings = Array.isArray(document.bindings) ? document.bindings : [];
  const views = Array.isArray(document.views) ? document.views : [];
  const points = (view: Record<string, unknown>) =>
    Array.isArray(view.callouts) ? view.callouts : [];
  return (
    <div className="item-detail">
      {item.kind === "template" ? (
        <>
          <strong>Template views</strong>
          <ul>
            {(views.length ? views : [document]).map((v, i) => (
              <li key={i}>
                {String(v.name || v.label || document.name || "Device")} ·{" "}
                {points(v).length} callouts
              </li>
            ))}
          </ul>
        </>
      ) : item.kind === "mapping" || item.kind === "controller" ? (
        <>
          <strong>{bindings.length} binding entries</strong>
          <ul>
            {bindings.map((b, i) => (
              <li key={i}>
                {String(b.actionmap || b.map)} / {String(b.action)} ·{" "}
                {String(b.input || "").trim() || "Unbound"}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          {item.kind === "browser-profile"
            ? "Saved web editor profile with its device assignments."
            : "Saved browser device and template selections."}
        </p>
      )}
    </div>
  );
}
