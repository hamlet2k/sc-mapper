import { useEffect, useState } from "react";
import { BUILTIN_PHOTO_RE } from "../lib/templates";
import { portable, getDocument, type Item } from "./library";

function TemplatePhoto({ value, label }: { value: unknown; label: string }) {
  const [image, setImage] = useState("");
  useEffect(() => {
    let active = true;
    setImage("");
    if (typeof value === "string") {
      if (BUILTIN_PHOTO_RE.test(value)) setImage(value);
      else if (/^sc-mapper-art:[a-f0-9-]{36}\/[a-f0-9]{64}\.webp$/.test(value))
        void portable({ image: value })
          .then((doc) => {
            if (active) setImage((doc as { image: string }).image);
          })
          .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [value]);
  return image ? (
    <img className="template-preview" src={image} alt={label} loading="lazy" />
  ) : null;
}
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
  const objects = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v)
      ? v.filter((x) => x && typeof x === "object" && !Array.isArray(x))
      : [];
  const bindings = objects(document.bindings);
  const views = objects(document.views);
  const callouts = objects(document.callouts);
  return (
    <div className="item-detail">
      {item.kind === "template" ? (
        <>
          <strong>Template views</strong>
          <ul>
            {(views.length ? views : [document]).map((v, i) => (
              <li key={i}>
                {String(v.name || v.label || document.name || "Device")} ·{" "}
                {
                  (views.length
                    ? callouts.filter((c) => (c.view || views[0]?.id) === v.id)
                    : callouts
                  ).length
                }{" "}
                callouts
                <TemplatePhoto
                  value={v.image}
                  label={String(v.name || v.label || document.name || "Device")}
                />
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
