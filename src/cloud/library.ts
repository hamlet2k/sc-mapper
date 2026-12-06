import { cloud } from "./client";
import { canonical, checkedMapping, digest } from "./mapping";

export type Kind =
  | "controller"
  | "mapping"
  | "template"
  | "browser-profile"
  | "browser-settings";
export type Item = { id: string; kind: Kind; name: string; created_at: string };
export type Candidate = {
  name: string;
  kind: Kind;
  value: Record<string, unknown>;
};
const bucket = cloud.storage.from("sc-mapper-art");
const photoRef = "sc-mapper-art:";
const asObject = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw new Error("Invalid saved data. Your browser copy is intact.");
  return v as Record<string, unknown>;
};
function local(key: string, fallback: unknown) {
  const raw = localStorage.getItem(key);
  return raw === null ? fallback : JSON.parse(raw);
}
async function getTemplates(): Promise<unknown[]> {
  const fallback = local("sc-mapper:templates", []);
  if (!Array.isArray(fallback))
    throw new Error("Could not read saved templates.");
  const rows = await new Promise<unknown[]>((resolve, reject) => {
    const req = indexedDB.open("sc-mapper-templates");
    req.onupgradeneeded = () => {
      req.transaction?.abort();
      resolve([]);
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("templates")) {
        db.close();
        resolve([]);
        return;
      }
      const tx = db.transaction("templates", "readonly"),
        get = tx.objectStore("templates").getAll();
      tx.oncomplete = () => {
        db.close();
        resolve(get.result);
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Could not read templates."));
      };
    };
  });
  return [
    ...new Map([...fallback, ...rows].map((t) => [canonical(t), t])).values(),
  ];
}
export async function discover(): Promise<Candidate[]> {
  const stored = asObject(local("sc-mapper:v1", { profiles: [] }));
  const slotStore = asObject(local("sc-mapper:slots:v1", {}));
  if (!Array.isArray(stored.profiles))
    throw new Error("Could not read saved profiles.");
  const list: Candidate[] = stored.profiles.map((p) => {
    const profile = asObject(p);
    return {
      name: String(profile.name || "Browser profile"),
      kind: "browser-profile",
      value: { profile, slots: slotStore[String(profile.id)] ?? null },
    };
  });
  for (const t of await getTemplates()) {
    const template = asObject(t);
    list.push({
      kind: "template",
      name: String(template.name || "Custom template"),
      value: template,
    });
  }
  const picks = local("sc-mapper:template-picks", {});
  if (
    Object.keys(slotStore).length ||
    Object.keys(asObject(picks)).length ||
    stored.activeId
  )
    list.push({
      kind: "browser-settings",
      name: "Browser device assignments",
      value: { slots: slotStore, picks, activeId: stored.activeId ?? null },
    });
  return list;
}
async function optimize(dataUrl: string): Promise<Blob> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight)
    throw new Error("Unreadable controller photo.");
  const canvas = document.createElement("canvas");
  for (const side of [1400, 1100, 850, 640, 480]) {
    const ratio = Math.min(
      1,
      side / Math.max(image.naturalWidth, image.naturalHeight),
    );
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/webp", 0.83),
    );
    if (blob?.type === "image/webp" && blob.size <= 262144) return blob;
  }
  throw new Error("Could not fit this photo within the upload limit.");
}
async function transform(
  value: unknown,
  stringValue: (s: string) => Promise<string>,
): Promise<unknown> {
  if (typeof value === "string") return stringValue(value);
  if (Array.isArray(value))
    return Promise.all(value.map((v) => transform(v, stringValue)));
  if (value && typeof value === "object") {
    const entries = await Promise.all(
      Object.entries(value).map(async ([k, v]) => [
        k,
        await transform(v, stringValue),
      ]),
    );
    return Object.fromEntries(entries);
  }
  return value;
}
export async function saveItem(owner: string, item: Candidate) {
  const source = item.kind + ":" + (await digest(canonical(item.value)));
  const { data: prior, error: priorError } = await cloud
    .from("mapper_library")
    .select("id")
    .eq("owner_id", owner)
    .eq("source_key", source)
    .maybeSingle();
  if (priorError) throw priorError;
  if (prior) return;
  const pending = new Map<string, Promise<string>>();
  const document = await transform(item.value, async (s) => {
    if (!s.startsWith("data:image/")) return s;
    if (!pending.has(s))
      pending.set(
        s,
        (async () => {
          const blob = await optimize(s),
            file =
              owner + "/" + (await digest(await blob.arrayBuffer())) + ".webp";
          const { error } = await bucket.upload(file, blob, {
            contentType: "image/webp",
            upsert: false,
          });
          if (error && !/already exists|duplicate/i.test(error.message))
            throw error;
          return photoRef + file;
        })(),
      );
    return pending.get(s)!;
  });
  const { error } = await cloud.from("mapper_library").upsert(
    {
      owner_id: owner,
      source_key: source,
      kind: item.kind,
      name: item.name.slice(0, 160),
      document,
    },
    { onConflict: "owner_id,source_key", ignoreDuplicates: true },
  );
  if (error) throw error;
  const { data, error: verifyError } = await cloud
    .from("mapper_library")
    .select("document")
    .eq("source_key", source)
    .eq("owner_id", owner)
    .single();
  if (verifyError || canonical(data?.document) !== canonical(document))
    throw new Error(
      "The cloud copy could not be verified. Your local copy is intact.",
    );
}
export async function getDocument(id: string, published = false) {
  const { data, error } = await cloud
    .from(published ? "mapper_publications" : "mapper_library")
    .select("document")
    .eq("id", id)
    .single();
  if (error) throw error;
  return asObject(data.document);
}
export async function portable(doc: Record<string, unknown>) {
  return transform(doc, async (s) => {
    if (!s.startsWith(photoRef)) return s;
    const { data, error } = await bucket.download(s.slice(photoRef.length));
    if (error) throw error;
    return new Promise<string>((resolve, reject) => {
      const f = new FileReader();
      f.onload = () => resolve(String(f.result));
      f.onerror = () => reject(f.error);
      f.readAsDataURL(data);
    });
  });
}
export async function publish(owner: string, item: Item) {
  if (
    item.kind !== "browser-profile" &&
    item.kind !== "controller" &&
    item.kind !== "mapping" &&
    item.kind !== "template"
  )
    throw new Error("Only device mappings and templates can be published.");
  const raw = await getDocument(item.id);
  let doc: unknown = raw;
  if (item.kind === "browser-profile")
    doc = (await import("./communityProfile")).shareProfile(raw, item.name);
  if (item.kind === "mapping") {
    const m = checkedMapping(raw);
    doc = {
      format: m.format,
      version: 1,
      app: "sc-mapper-desktop",
      savedAt: m.savedAt,
      device: {
        name: m.device.name,
        productName: m.device.productName,
        vidPid: "",
        jsSlot: m.device.jsSlot,
        template: m.device.template,
      },
      bindings: m.bindings.map(
        ({ actionmap, action, input, activation_mode, multi_tap }) => ({
          actionmap,
          action,
          input,
          activation_mode,
          multi_tap,
        }),
      ),
      optionsXml: m.optionsXml,
    };
  }
  const assets = new Set<string>();
  await transform(doc, async (s) => {
    if (s.startsWith(photoRef)) {
      const path = s.slice(photoRef.length);
      if (!path.startsWith(owner + "/"))
        throw new Error(
          "Copy this artwork to your own library before publishing.",
        );
      assets.add(path);
    }
    return s;
  });
  const { error } = await cloud.from("mapper_publications").upsert(
    {
      source_id: item.id,
      kind: item.kind,
      name: item.name,
      owner_id: owner,
      document: doc,
      assets: [...assets],
    },
    { onConflict: "owner_id,source_id" },
  );
  if (error) throw error;
}
export function download(name: string, value: unknown) {
  const url = URL.createObjectURL(
    typeof value === "string"
      ? new Blob([value], { type: "application/xml" })
      : new Blob([JSON.stringify(value, null, 2)], {
          type: "application/json",
        }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
