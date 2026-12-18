import { useMemo } from "react";
import type { Binding, Mapping } from "./mapping";
import {
  actionFor,
  bindingGroups,
  effectiveGroups,
  inputName,
  optionXml,
  readOptions,
  sameBindings,
} from "./deviceWorkspace";

const describe = (rows: Binding[] = []) =>
  rows
    .filter((b) => b.input.trim())
    .map((b) =>
      [
        inputName(b.input),
        b.activation_mode?.replaceAll("_", " "),
        b.multi_tap && b.multi_tap + " taps",
      ]
        .filter(Boolean)
        .join(" · "),
    )
    .join(", ") || "Unbound";
function groups(xml: string) {
  return new Map(
    Array.from(readOptions(xml).children, (el) => [
      el.tagName,
      new XMLSerializer().serializeToString(el),
    ]),
  );
}
export function MappingChanges({
  current,
  reported,
  update,
  conflict,
}: {
  current: Mapping;
  reported: Mapping;
  update: (m: Mapping) => void;
  conflict: boolean;
}) {
  const changes = useMemo(() => {
    const mine = effectiveGroups(current),
      old = effectiveGroups(reported);
    return [...new Set([...old.keys(), ...mine.keys()])]
      .filter((key) => !sameBindings(mine.get(key), old.get(key)))
      .map((key) => ({
        key,
        a: actionFor((mine.get(key) ?? old.get(key))![0]),
        local: describe(mine.get(key)),
        remote: describe(old.get(key)),
      }));
  }, [current, reported]);
  const tuning = useMemo(() => {
    const mine = groups(current.optionsXml),
      old = groups(reported.optionsXml);
    return [...new Set([...mine.keys(), ...old.keys()])]
      .filter((k) => mine.get(k) !== old.get(k))
      .map((k) => ({ k, local: mine.get(k), remote: old.get(k) }));
  }, [current.optionsXml, reported.optionsXml]);
  const total = changes.length + tuning.length;
  if (!total && !conflict) return null;
  return (
    <details className="changes">
      <summary>
        {total} {total === 1 ? "difference" : "differences"} from Windows
      </summary>
      {changes.map(({ key, a, local, remote }) => (
        <div className="diff-row" key={key}>
          <strong>{a.label}</strong>
          <small>{a.id}</small>
          <span>Windows · {remote}</span>
          <span>Web edit · {local}</span>
          <button
            onClick={() =>
              update({
                ...current,
                bindings: [
                  ...current.bindings.filter(
                    (b) => b.actionmap + "/" + b.action !== key,
                  ),
                  ...(bindingGroups(reported.bindings).get(key) ?? []),
                ],
              })
            }
          >
            Use Windows for {a.label}
          </button>
        </div>
      ))}
      {tuning.map(({ k, local, remote }) => (
        <div className="diff-row" key={k}>
          <strong>{k.replaceAll("_", " ")}</strong>
          <small>Windows</small>
          <code>{remote || "Game default"}</code>
          <small>Web edit</small>
          <code>{local || "Game default"}</code>
          <button
            onClick={() => {
              const root = readOptions(current.optionsXml);
              for (const el of Array.from(root.children))
                if (el.tagName === k) el.remove();
              if (remote)
                root.appendChild(
                  root.ownerDocument.importNode(
                    readOptions(remote).firstElementChild!,
                    true,
                  ),
                );
              update({ ...current, optionsXml: optionXml(root) });
            }}
          >
            Use Windows tuning
          </button>
        </div>
      ))}
    </details>
  );
}
