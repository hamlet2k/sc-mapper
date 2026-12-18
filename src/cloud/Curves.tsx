import { useMemo, useState } from "react";
import { Ico } from "../components/icons";
import { GroupEditor } from "../components/DeviceSettings";
import {
  parseSettings,
  groupValues,
  type GroupPatch,
  fmtNum,
} from "../lib/devopts";
import { tidyCurve } from "../lib/ranges";
import type { Mapping } from "./mapping";
import { axisTree, optionXml, readOptions } from "./deviceWorkspace";

// Edit the selected fields in place so newer game fields survive an older web client.
export function editTuning(xml: string, names: string[], patch: GroupPatch) {
  const root = readOptions(xml);
  for (const name of names) {
    const group =
      Array.from(root.children).find((el) => el.tagName === name) ??
      root.ownerDocument.createElement(name);
    if (!group.parentNode) root.appendChild(group);
    for (const [key, value] of [
      ["invert", patch.invert],
      ["exponent", patch.exponent],
    ] as const) {
      if (value === null) group.removeAttribute(key);
      else if (value !== undefined)
        group.setAttribute(
          key,
          typeof value === "boolean" ? (value ? "1" : "0") : fmtNum(value),
        );
    }
    if (patch.curve !== undefined || typeof patch.exponent === "number") {
      const curve = Array.from(group.children).find(
        (el) => el.tagName === "nonlinearity_curve",
      );
      if (patch.curve) {
        group.removeAttribute("exponent");
        const next =
          curve ?? root.ownerDocument.createElement("nonlinearity_curve");
        if (!next.parentNode) group.appendChild(next);
        for (const point of Array.from(next.children))
          if (point.tagName === "point") point.remove();
        for (const { x, y } of tidyCurve(patch.curve)) {
          const point = root.ownerDocument.createElement("point");
          point.setAttribute("in", fmtNum(x));
          point.setAttribute("out", fmtNum(y));
          next.appendChild(point);
        }
      } else curve?.remove();
    }
    if (
      !group.attributes.length &&
      !group.children.length &&
      !group.textContent?.trim()
    )
      group.remove();
  }
  return optionXml(root);
}
const reset = { invert: null, exponent: null, curve: null };
export default function Curves({
  mapping,
  update,
}: {
  mapping: Mapping;
  update: (m: Mapping) => void;
}) {
  const [filter, setFilter] = useState(""),
    [name, select] = useState("flight_move_pitch");
  const tree = axisTree(mapping.device.jsSlot);
  const groups = tree?.groups.filter((g) => g.showCurve || g.showInvert) ?? [];
  const settings = useMemo(
    () => parseSettings([readOptions(mapping.optionsXml)]),
    [mapping.optionsXml],
  );
  const value = (n: string) => groupValues(settings, "", 1, n);
  const tuned = groups.filter((g) => {
    const v = value(g.name);
    return (
      v &&
      (v.invert !== undefined ||
        v.exponent !== undefined ||
        v.curve ||
        v.emptyCurve)
    );
  });
  const choices = groups.filter((g) =>
    (g.name + " " + g.label).toLowerCase().includes(filter.toLowerCase()),
  );
  const selected = choices.find((g) => g.name === name) ?? choices[0];
  const change = (names: string[], patch: GroupPatch) =>
    update({
      ...mapping,
      optionsXml: editTuning(mapping.optionsXml, names, patch),
    });
  return (
    <section aria-label="Curve settings">
      {tree &&
        (mapping.device.jsSlot < 1 ||
          mapping.device.jsSlot > (tree.instances ?? 8)) && (
          <p>
            Windows keeps this tuning with the profile. Star Citizen applies it
            when the device is assigned to JS1–JS{tree.instances ?? 8}.
          </p>
        )}
      <div className="controls">
        <label>
          Find a curve
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        <button
          title="Reset curves and inversion"
          aria-label="Reset curves and inversion"
          disabled={!tuned.length}
          onClick={() => {
            if (
              confirm(
                "Reset curves and inversion for " + mapping.device.name + "?",
              )
            )
              change(
                tuned.map((g) => g.name),
                reset,
              );
          }}
        >
          <Ico name="reset" />
        </button>
      </div>
      <div className="device-columns curves-columns">
        <div className="curve-list">
          {Array.from(new Set(choices.map((g) => g.parent || ""))).map(
            (parent) => (
              <div key={parent}>
                <h3>
                  {tree?.groups.find((g) => g.name === parent)?.label ||
                    "Axis settings"}
                </h3>
                {choices
                  .filter((g) => (g.parent || "") === parent)
                  .map((g) => (
                    <button
                      key={g.name}
                      aria-label={g.label + " · " + g.name}
                      aria-pressed={g.name === selected?.name}
                      onClick={() => select(g.name)}
                    >
                      {g.label}
                      <small>
                        {tuned.some((t) => t.name === g.name)
                          ? "Custom"
                          : "Game default"}
                      </small>
                    </button>
                  ))}
              </div>
            ),
          )}
        </div>
        <div className="control-inspector">
          {selected ? (
            <GroupEditor
              key={selected.name}
              g={selected}
              path={groups.find((g) => g.name === selected.parent)?.label ?? ""}
              vals={value(selected.name)}
              axes={{}}
              axis=""
              setAxis={() => {}}
              preview={false}
              onPatch={(_, p) => change([selected.name], p)}
              onReset={() => change([selected.name], reset)}
            />
          ) : (
            <p>No matching controls.</p>
          )}
        </div>
      </div>
    </section>
  );
}
