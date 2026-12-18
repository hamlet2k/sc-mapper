import { useEffect, useState } from "react";
import {
  filterNames,
  type ControlFilter,
  type Signal,
  signalOrder,
} from "./controlSignals";
import { keyLabel } from "../lib/inputs";
export function SignalBadges({ tags }: { tags?: Set<Signal> }) {
  return (
    <>
      {signalOrder
        .filter((t) => tags?.has(t))
        .map((t) => (
          <span key={t} data-signal={t} className="control-badge">
            {t}
          </span>
        ))}
    </>
  );
}
export function ControlToolbar({
  filters,
  toggle,
  search,
  setSearch,
}: {
  filters: ControlFilter[];
  toggle: (f: ControlFilter) => void;
  search: string;
  setSearch: (s: string) => void;
}) {
  return (
    <div className="diagram-filters">
      <input
        aria-label="Find a control"
        type="search"
        placeholder="Find an action or control…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {filterNames.map((f) => (
        <button
          key={f}
          title={
            f === "Discrepancies"
              ? "Changes since the last Windows report, including game differences reported by compatible clients"
              : undefined
          }
          aria-pressed={filters.includes(f)}
          onClick={() => toggle(f)}
        >
          {f}
        </button>
      ))}
    </div>
  );
}
const modifiers: Record<string, string> = {
  AltLeft: "lalt",
  AltRight: "ralt",
  ControlLeft: "lctrl",
  ControlRight: "rctrl",
  ShiftLeft: "lshift",
  ShiftRight: "rshift",
};
export const modLabel = (layer: string, dualSense = false) =>
  layer
    ? layer
        .split("+")
        .map((k) =>
          k === "shoulderl"
            ? (dualSense ? "L1" : "LB")
            : k === "shoulderr"
              ? (dualSense ? "R1" : "RB")
              : keyLabel(k, "kb"),
        )
        .join("+")
    : "None";
export function useHeldLayer(enabled: boolean) {
  const [held, set] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const down = (e: KeyboardEvent) => {
      const k = modifiers[e.code];
      if (
        !k ||
        e.repeat ||
        (e.target as HTMLElement)?.closest(
          "input,select,textarea,[contenteditable=true],dialog",
        )
      )
        return;
      set((s) => (s.includes(k) ? s : [...s, k].sort()));
    };
    const up = (e: KeyboardEvent) => {
      const k = modifiers[e.code];
      if (k) set((s) => s.filter((v) => v !== k));
    };
    const reset = () => set([]);
    const hidden = () => {
      if (document.hidden) reset();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [enabled]);
  return enabled ? held.join("+") : "";
}
