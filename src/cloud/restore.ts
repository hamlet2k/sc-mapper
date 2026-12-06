import { canonical } from "./mapping";
import { PROFILE_STORAGE_KEY } from "../lib/site";
import { SLOTS_KEY } from "../lib/slots";

// Preserve every existing browser entry. Give the restored profile its own identity and slot map.
export async function restoreBrowserCopy(doc: Record<string, unknown>) {
  const p = doc.profile as Record<string, unknown> | undefined;
  if (
    !p ||
    typeof p.name !== "string" ||
    !Array.isArray(p.devices) ||
    !p.rebinds ||
    typeof p.rebinds !== "object"
  )
    throw new Error("This is not a saved browser profile.");
  const restore = () => {
    const store = JSON.parse(
      localStorage.getItem(PROFILE_STORAGE_KEY) ||
        '{"profiles":[],"activeId":null}',
    );
    const slots = JSON.parse(localStorage.getItem(SLOTS_KEY) || "{}");
    if (!Array.isArray(store.profiles) || typeof slots !== "object" || !slots)
      throw new Error("Could not read current editor data.");
    const id = crypto.randomUUID(),
      profile = { ...p, id, name: p.name + " (library copy)" };
    if (doc.slots)
      localStorage.setItem(
        SLOTS_KEY,
        JSON.stringify({ ...slots, [id]: doc.slots }),
      );
    try {
      localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify({
          ...store,
          profiles: [...store.profiles, profile],
          activeId: id,
        }),
      );
    } catch (error) {
      if (doc.slots) {
        const latest = JSON.parse(localStorage.getItem(SLOTS_KEY) || "{}");
        delete latest[id];
        localStorage.setItem(SLOTS_KEY, JSON.stringify(latest));
      }
      throw error;
    }
    const saved = JSON.parse(
      localStorage.getItem(PROFILE_STORAGE_KEY) || "{}",
    ).profiles?.find((r: { id: string }) => r.id === id);
    if (canonical(saved) !== canonical(profile))
      throw new Error("The browser copy could not be verified.");
  };
  if (navigator.locks)
    await navigator.locks.request("sc-mapper:restore-library-copy", restore);
  else restore();
}
