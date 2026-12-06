// Integration test against an explicitly supplied SC Mapper backend and isolated browser contexts.
// Sets up two disposable accounts and removes their data in finally. No player records are edited.
import { checkRigWorkspace } from "./rig-workspace-checks.mjs";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
const {
  SC_TEST_SUPABASE_URL: url,
  SC_TEST_PUBLIC_KEY: key,
  SC_TEST_ADMIN_KEY: adminKey,
  SC_TEST_WEB: web,
  SC_TEST_DESKTOP: desktop,
} = process.env;
if (![url, key, adminKey, web, desktop].every(Boolean))
  throw new Error(
    "Supply the test backend, keys, library URL and desktop mock URL.",
  );
const admin = createClient(url, adminKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const api = () =>
  createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const browser = await chromium.launch(
  process.env.SC_CHROME_PATH
    ? { executablePath: process.env.SC_CHROME_PATH }
    : {},
);
const ids = [],
  errors = [],
  sessionA = api(),
  sessionB = api();
let actor;
const check = (msg) => console.log("PASS " + msg);
try {
  const password = randomBytes(24).toString("base64url");
  async function user(client) {
    const email = "scmapper-qa-" + randomUUID() + "@example.invalid";
    const r = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    assert.ifError(r.error);
    ids.push(r.data.user.id);
    const signed = await client.auth.signInWithPassword({ email, password });
    assert.ifError(signed.error);
    return { id: r.data.user.id, email };
  }
  actor = await user(sessionA);
  if (process.env.SC_TEST_NATIVE_CDP) {
    const native = await chromium.connectOverCDP(
      process.env.SC_TEST_NATIVE_CDP,
    );
    const window = native
      .contexts()[0]
      .pages()
      .find((p) => p.url().startsWith("http://tauri.localhost/"));
    assert.ok(window, "Expected a separate SC Mapper test window");
    await window.locator("[data-tab=settings]").click();
    const account = window
      .locator("section")
      .filter({ has: window.getByText("Profile library", { exact: true }) })
      .last();
    await account.getByLabel("Email", { exact: true }).fill(actor.email);
    await account.getByLabel("Password", { exact: true }).fill(password);
    await account.getByRole("button", { name: "Sign in", exact: true }).click();
    await account.getByLabel("Computer name").waitFor();
    assert.ok(await window.evaluate(() => !!crypto.subtle));
    await account.getByRole("button", { name: "Sign out" }).click();
    await account
      .getByRole("button", { name: "Sign in", exact: true })
      .waitFor();
    await native.close();
    check(
      "packaged Windows application signed in and out using its own WebView",
    );
  }
  await user(sessionB);
  const ctx = await browser.newContext({ acceptDownloads: true }),
    page = await ctx.newPage(),
    desktopCtx = await browser.newContext();
  page.setDefaultTimeout(13000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(web);
  await page.getByLabel("Email", { exact: true }).fill(actor.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("heading", { name: "My library" }).waitFor();
  // Simulate real browser storage before an opt-in migration; compare the exact saved bytes afterwards.
  const old = await page.evaluate(() => {
    const profile = {
      id: "fixture-profile",
      name: "Old flight controls",
      devices: [],
      rebinds: {
        spaceship_movement: {
          v_afterburner: [{ slot: "js", instance: 1, input: "button3" }],
        },
      },
      importedAt: "2026-01-01",
      fileName: "test.xml",
      rebindCount: 1,
    };
    const saved = JSON.stringify({ profiles: [profile], activeId: profile.id });
    localStorage.setItem("sc-mapper:v1", saved);
    const c = document.createElement("canvas");
    c.width = 48;
    c.height = 32;
    c.getContext("2d").fillRect(0, 0, 24, 32);
    const image = c.toDataURL("image/png");
    localStorage.setItem(
      "sc-mapper:templates",
      JSON.stringify(
        ["Fixture left", "Fixture right"].map((name, i) => ({
          format: "sc-mapper-device-template",
          version: 1,
          name,
          id: "fixture-" + i,
          aspect: 1.5,
          match: [],
          image,
          callouts: [],
        })),
      ),
    );
    return saved;
  });
  await page.getByRole("button", { name: "Import from this browser" }).click();
  await page.getByRole("button", { name: "Copy selected" }).click();
  await page.getByText(/Verified \d+ cloud copies/).waitFor();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("sc-mapper:v1")),
    old,
  );
  const aItems = await sessionA.from("mapper_library").select("*");
  assert.ifError(aItems.error);
  assert.equal(aItems.data.length, 4);
  const objects = await sessionA.storage.from("sc-mapper-art").list(actor.id);
  assert.ifError(objects.error);
  assert.equal(objects.data.length, 1);
  assert.match(objects.data[0].name, /\.webp$/);
  assert.ok(objects.data[0].metadata.size <= 262144);
  const bItems = await sessionB.from("mapper_library").select("*");
  assert.ifError(bItems.error);
  assert.equal(bItems.data.length, 0);
  await page.getByRole("button", { name: "Import from this browser" }).click();
  await page.getByRole("button", { name: "Copy selected" }).click();
  await page.getByText(/Verified \d+ cloud copies/).waitFor();
  assert.equal(
    (await sessionA.from("mapper_library").select("id")).data.length,
    4,
  );
  await page.getByRole("button", { name: "Copy to web editor" }).click();
  await page.getByText("A new copy is ready in the web editor.").waitFor();
  const restored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("sc-mapper:v1")),
  );
  assert.equal(restored.profiles.length, 2);
  assert.notEqual(restored.profiles[0].id, restored.profiles[1].id);
  assert.deepEqual(restored.profiles[0].rebinds, restored.profiles[1].rebinds);
  check(
    "private browser import, retry, compressed photo reuse, and restore as a separate profile",
  );
  const file = actor.id + "/" + objects.data[0].name;
  assert.ok(
    (await sessionB.storage.from("sc-mapper-art").download(file)).error,
  );
  const templateRow = page
    .getByRole("listitem")
    .filter({ hasText: "Fixture left" });
  await templateRow.getByRole("button", { name: "Publish…" }).click();
  await page.getByRole("button", { name: "Publish copy" }).click();
  await page.getByText("Published to the community.").waitFor();
  const anon = api();
  const pubs = await anon
    .from("mapper_publications")
    .select("*")
    .eq("owner_id", actor.id);
  assert.ifError(pubs.error);
  assert.equal(pubs.data.length, 1);
  const publicPage = await browser.newPage();
  const shared = new URL(web);
  shared.searchParams.set("share", pubs.data[0].id);
  await publicPage.goto(shared.href);
  await publicPage
    .getByRole("heading", { name: "Community profiles" })
    .waitFor();
  const preview = publicPage.getByRole("img", { name: "Fixture left" });
  await preview.waitFor();
  await preview.evaluate((img) => img.decode());
  await publicPage.close();
  assert.ifError(
    (await anon.storage.from("sc-mapper-art").download(file)).error,
  );
  await page.getByRole("button", { name: "Community", exact: true }).click();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Fixture left" })
    .getByRole("button", { name: "Unpublish" })
    .click();
  await page.getByText("Publication removed.").waitFor();
  assert.ok((await anon.storage.from("sc-mapper-art").download(file)).error);
  check("anonymous access follows explicit publication and removal");
  await page.getByRole("button", { name: "My library", exact: true }).click();
  const backup = page
    .getByRole("listitem")
    .filter({ hasText: "Old flight controls" });
  await backup.getByRole("button", { name: "Publish…" }).click();
  await page.getByRole("button", { name: "Publish copy" }).click();
  await page.getByText("Published to the community.").waitFor();
  const full = await anon
    .from("mapper_publications")
    .select("id,document")
    .eq("owner_id", actor.id)
    .single();
  assert.ifError(full.error);
  assert.match(full.data.document.layout, /js1_button3/);
  assert.ok(!JSON.stringify(full.data.document).includes("fixture-profile"));
  const visitor = await browser.newPage();
  shared.searchParams.set("share", full.data.id);
  await visitor.goto(shared.href);
  await visitor.getByRole("button", { name: "Copy to web editor" }).click();
  await visitor.getByText("A new copy is ready in the web editor.").waitFor();
  const copied = await visitor.evaluate(
    () => JSON.parse(localStorage.getItem("sc-mapper:v1")).profiles[0],
  );
  assert.equal(
    copied.rebinds.spaceship_movement.v_afterburner[0].input,
    "button3",
  );
  await visitor.close();
  await page.getByRole("button", { name: "Community", exact: true }).click();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Old flight controls" })
    .getByRole("button", { name: "Unpublish" })
    .click();
  await page.getByText("Publication removed.").waitFor();
  check(
    "a whole browser profile can be shared and opened by a signed-out visitor",
  );

  const dp = await desktopCtx.newPage();
  dp.setDefaultTimeout(15000);
  dp.on("pageerror", (e) => errors.push(e.message));
  await dp.goto(desktop);
  await dp.locator("[data-tab=settings]").click();
  const panel = dp
    .locator("section")
    .filter({ has: dp.getByText("Profile library", { exact: true }) })
    .last();
  await panel.getByLabel("Email", { exact: true }).fill(actor.email);
  await panel.getByLabel("Password", { exact: true }).fill(password);
  await panel.getByRole("button", { name: "Sign in", exact: true }).click();
  await panel.getByLabel("Computer name").fill("Fixture flight computer");
  await panel.getByRole("button", { name: "Link computer" }).click();
  await panel.getByText(/Last synced/).waitFor();
  await page.getByRole("button", { name: "My computers" }).click();
  await page.getByRole("heading", { name: "My computers" }).waitFor();
  const devices = (await sessionA.from("mapper_devices").select("*")).data;
  assert.ok(devices.length > 0);
  const original =
    devices.find((d) => d.mapping.bindings.some((b) => b.input.trim())) ||
    devices[0];
  if (process.env.SC_WORKSPACE_SHOTS) {
    const ursa = page
      .getByRole("navigation", { name: "Reported devices" })
      .getByRole("button", { name: /Ursa.*Minor/i })
      .first();
    await page.getByRole("navigation", { name: "Reported devices" }).waitFor();
    if (await ursa.count()) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await ursa.click();
      await page
        .getByRole("button", { name: /Grips \(rear\) and levers/i })
        .click();
      await page
        .getByRole("button", { name: /Knob.*3.pos/i })
        .first()
        .click();
      await page
        .locator(".position-choices button")
        .filter({ hasText: "B32" })
        .click();
      await page
        .locator(".diagram-scroll img")
        .first()
        .evaluate((img) => img.decode());
      await page.screenshot({
        path: process.env.SC_WORKSPACE_SHOTS + "/web-device.png",
      });
    }
  }
  await page
    .getByRole("navigation", { name: "Reported devices" })
    .getByRole("button", { name: original.mapping.device.name, exact: false })
    .first()
    .click();
  await page
    .getByRole("heading", { name: original.mapping.device.name, exact: false })
    .waitFor();
  const second = await sessionA
    .from("mapper_rigs")
    .insert({ name: "Other flight computer", owner_id: actor.id })
    .select("id")
    .single();
  assert.ifError(second.error);
  const secondDevice = await sessionA.from("mapper_devices").insert({
    rig_id: second.data.id,
    owner_id: actor.id,
    device_key: original.device_key,
    content_hash: original.content_hash,
    mapping: original.mapping,
  });
  assert.ifError(secondDevice.error);
  const targets = await sessionB
    .from("mapper_devices")
    .update({ pending: original.mapping, base_hash: original.content_hash })
    .eq("device_key", original.device_key)
    .select("revision");
  assert.ifError(targets.error);
  assert.equal(targets.data.length, 0);
  await page.getByRole("button", { name: /Add a new binding/ }).click();
  await page
    .getByLabel("Find a binding")
    .fill("spaceship_movement/v_afterburner");
  await page.locator(".action-name").first().click();
  await page.getByLabel("Input", { exact: true }).fill("button59");
  await page.getByRole("button", { name: "Add binding", exact: true }).click();
  await desktopCtx.setOffline(true);
  await page.getByRole("button", { name: "Queue for this computer" }).click();
  await page.getByText("Pending sync with this computer.").waitFor();
  const pending = await sessionA
    .from("mapper_devices")
    .select("*")
    .eq("rig_id", original.rig_id)
    .eq("device_key", original.device_key)
    .single();
  assert.ifError(pending.error);
  assert.ok(
    pending.data.pending?.bindings.some((b) => b.input === "button59"),
    "expected selected device to have the queued input",
  );
  assert.equal(
    pending.data.mapping.bindings[0]?.input,
    original.mapping.bindings[0]?.input,
  );
  await desktopCtx.setOffline(false);
  await panel.getByRole("button", { name: "Sync now" }).click();
  let applied;
  for (let attempt = 0; attempt < 60; attempt++) {
    const result = await sessionA
      .from("mapper_devices")
      .select("*")
      .eq("rig_id", original.rig_id)
      .eq("device_key", original.device_key)
      .single();
    assert.ifError(result.error);
    applied = result.data;
    if (!applied.pending && applied.revision > pending.data.revision) break;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  assert.ok(
    applied.mapping.bindings.some((b) => b.input === "button59"),
    JSON.stringify({
      revision: applied.revision,
      queued: pending.data.revision,
      stillPending: !!applied.pending,
      contentChanged: applied.content_hash !== original.content_hash,
      device: original.mapping.device.name,
      ui: await panel.getByRole("status").innerText(),
      localHasEdit: await dp.evaluate(() =>
        Object.entries(localStorage).some(
          ([k, v]) => k.includes("profile") && v.includes("button59"),
        ),
      ),
    }),
  );
  assert.deepEqual(
    devices
      .filter((d) => d.device_key !== original.device_key)
      .map((d) => d.mapping.bindings),
    (await sessionA.from("mapper_devices").select("*")).data
      .filter((d) => d.device_key !== original.device_key)
      .map((d) => d.mapping.bindings),
  );
  check(
    "Windows sign-in, rig registration, offline queue, targeted local application, and acknowledgement",
  );
  const other = await sessionA
    .from("mapper_devices")
    .select("mapping,pending,revision")
    .eq("rig_id", second.data.id)
    .eq("device_key", original.device_key)
    .single();
  assert.ifError(other.error);
  assert.deepEqual(other.data.mapping, original.mapping);
  assert.equal(other.data.pending, null);
  assert.equal(other.data.revision, 1);
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await page
    .getByLabel("Computer", { exact: true })
    .selectOption(second.data.id);
  await page
    .getByRole("heading", { name: original.mapping.device.name, exact: false })
    .waitFor();
  check("a second computer with the same device has independent bindings");
  await checkRigWorkspace(page, sessionA, actor.id);
  assert.deepEqual(errors, []);
  check("no unhandled browser errors");
} finally {
  await browser.close();
  if (actor) {
    const files = await admin.storage.from("sc-mapper-art").list(actor.id);
    if (files.data?.length) {
      const r = await admin.storage
        .from("sc-mapper-art")
        .remove(files.data.map((f) => actor.id + "/" + f.name));
      assert.ifError(r.error);
    }
  }
  for (const id of ids) {
    const r = await admin.auth.admin.deleteUser(id);
    assert.ifError(r.error);
  }
}
