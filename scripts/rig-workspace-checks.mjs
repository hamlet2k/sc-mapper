import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

// Use only the disposable signed-in account created by test-profile-library.
export async function checkRigWorkspace(page, client, owner) {
  const { data: rig, error } = await client
    .from("mapper_rigs")
    .insert({ owner_id: owner, name: "Workspace controls fixture" })
    .select("id")
    .single();
  assert.ifError(error);
  const device = (name, slot, template, bindings, optionsXml = "") => ({
    rig_id: rig.id,
    owner_id: owner,
    device_key: randomBytes(32).toString("hex"),
    content_hash: randomBytes(32).toString("hex"),
    mapping: {
      format: "sc-mapper-device-mapping",
      app: "sc-mapper-desktop",
      version: 1,
      savedAt: new Date().toISOString(),
      device: { name, jsSlot: slot, template, productName: name, vidPid: "" },
      bindings,
      optionsXml,
    },
  });
  const b = (actionmap, action, input) => ({
    actionmap,
    action,
    input,
    activation_mode: null,
    multi_tap: null,
  });
  const stick = device(
    "Test throttle",
    7,
    { id: "builtin-tm-viper-tqs-mission-pack", name: "Viper TQS Mission Pack" },
    [
      b("spaceship_movement", "v_afterburner", "button32"),
      b("vehicle_general", "test_boost", "button32"),
    ],
    '<flight_move_pitch invert="1"/><future_motion untouched="yes"><custom/></future_motion>',
  );
  const kb = device("Test keyboard", 1001, null, [
    b("player", "jump", "n"),
    b("player", "leanleft", "rctrl+f10"),
    b("player", "leanright", "rctrl+f10"),
    b("player", "reloadSecondary", "f10"),
    b("player", "reload", "rctrl+f10"),
    b("player", "prone", "rctrl+f10"),
  ]);
  const mouse = device("Test mouse", 1002, null, [
    b("player", "leanleft", "lalt+mouse4"),
    b("player", "leanright", "lalt+mouse4"),
  ]);
  const gamepad = device(
    "Test gamepad",
    1003,
    { id: "builtin-ps5-dualsense", name: "Sony PlayStation 5 DualSense" },
    [
      b("default", "ui_up", "x"),
      b("player", "leanleft", "shoulderl+a"),
      b("player", "leanright", "shoulderl+a"),
    ],
  );
  const keyboardMap = "player";
  const inserted = await client
    .from("mapper_devices")
    .insert([stick, kb, mouse, gamepad]);
  assert.ifError(inserted.error);
  // Exercise the additive desktop report against older and migrated test databases.
  // Only augment this disposable keyboard row in the read response.
  const deviceReads = "**/rest/v1/mapper_devices?*";
  const observeKeyboard = async (route) => {
    const request = route.request();
    if (
      request.method() !== "GET" ||
      new URL(request.url()).searchParams.get("select") !== "*"
    )
      return route.fallback();
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const rows = await response.json();
    if (!Array.isArray(rows)) return route.fulfill({ response });
    for (const row of rows)
      if (row.device_key === kb.device_key)
        row.input_report = {
          local: [],
          game: [
            { input: "f11", actions: ["player/leanleft"], cleared: false },
          ],
        };
    return route.fulfill({ response, json: rows });
  };
  await page.route(deviceReads, observeKeyboard);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Refresh").click();
  await page.getByLabel("Computer", { exact: true }).selectOption(rig.id);
  await button("Test throttle (JS7)").click();
  await button("Binding list").click();
  await button("Shared input").click();
  assert.equal(
    await button("Shared input").getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.locator(".action-row").count(), 2);
  await button("Collapse all").click();
  assert.equal(await page.locator(".action-row").count(), 0);
  await button("Expand all").click();
  await page
    .locator(".action-name")
    .filter({ hasText: /^Boost$/ })
    .first()
    .click();
  if (process.env.SC_WORKSPACE_SHOTS)
    await page.screenshot({
      path: process.env.SC_WORKSPACE_SHOTS + "/bindings.png",
    });
  await button("Double tap").click();
  await button("Undo").click();
  assert.equal(
    await button("Game default").getAttribute("aria-pressed"),
    "true",
  );
  await button("Redo").click();
  await button("Game default").click();
  await button("Close").click();
  await button("Diagram").click();
  await page
    .getByRole("group", { name: "Photo views" })
    .getByRole("button")
    .nth(1)
    .click();
  assert.ok(await page.locator("[data-testid=device-canvas-view]").count());
  await page.locator(".diagram-label").first().click();
  assert.ok(
    (await page
      .locator(".control-inspector .position-choices button")
      .count()) > 0,
  );
  const photo = page.locator(".diagram-scroll img").first();
  await photo.evaluate((img) => img.decode());
  assert.ok(await photo.evaluate((img) => img.naturalWidth > 0));
  if (process.env.SC_WORKSPACE_SHOTS)
    await page.locator(".diagram-scroll").screenshot({
      path: process.env.SC_WORKSPACE_SHOTS + "/diagram.png",
      animations: "disabled",
    });
  const oldViewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "Diagram fits a phone width",
  );
  if (process.env.SC_WORKSPACE_SHOTS)
    await page.screenshot({
      path: process.env.SC_WORKSPACE_SHOTS + "/web-mobile.png",
    });
  await button("Navigation").click();
  await button("Devices").click();
  await page
    .locator(".devices-overview")
    .getByRole("button", { name: /Test throttle/ })
    .click();
  await page.setViewportSize(oldViewport);
  await button("Curves and inversion").click();
  await button("Flight (Pitch) · flight_move_pitch").click();
  if (process.env.SC_WORKSPACE_SHOTS)
    await page.screenshot({
      path: process.env.SC_WORKSPACE_SHOTS + "/web-curves.png",
    });
  assert.equal(
    await page.getByLabel("Invert", { exact: true }).inputValue(),
    "1",
  );
  page.once("dialog", (d) => d.accept());
  await button("Reset curves and inversion").click();
  await button("Queue for this computer").click();
  await page
    .getByText("Pending sync with this computer.", { exact: true })
    .waitFor();
  const read = async (dev) =>
    (
      await client
        .from("mapper_devices")
        .select("pending")
        .eq("rig_id", rig.id)
        .eq("device_key", dev.device_key)
        .single()
    ).data.pending;
  const pending = await read(stick);
  assert.match(pending.optionsXml, /future_motion untouched="yes"/);
  assert.doesNotMatch(pending.optionsXml, /flight_move_pitch/);
  assert.deepEqual(pending.bindings, stick.mapping.bindings);
  await button("Test keyboard").click();
  const layers = page.getByRole("group", { name: "Modifier layer" });
  await button("Discrepancies").click();
  const observed = page.locator('[data-key="f11"]');
  assert.equal(await observed.getAttribute("data-game"), "true");
  assert.equal(await observed.getAttribute("data-dim"), null);
  await observed.click();
  await page.getByText("Changed in game", { exact: true }).waitFor();
  await button("Discrepancies").click();
  await page.unroute(deviceReads, observeKeyboard);
  const keyboardNav = page.locator(".device-links button").filter({hasText: "Test keyboard"});
  assert.equal(await keyboardNav.locator(".device-conflict").count(), 1);
  assert.equal(await layers.locator('[data-layer="rctrl"] .layer-conflict').count(), 1);
  await button("Binding list").click();
  await button("Collapse all").click();
  await page.locator('.group-heading[aria-expanded="false"] [data-signal="Conflict"]').first().waitFor();
  await button("Diagram").click();
  const f10 = page.locator('[data-key="f10"]');
  assert.ok(Number(await f10.getAttribute("data-count")) >= 1);
  assert.equal(await f10.getAttribute("data-conflict"), null);
  await page.keyboard.down("ControlRight");
  await page.waitForFunction(
    () =>
      document.querySelector('[data-key="f10"]')?.getAttribute("data-combo") ===
      "rctrl+f10",
  );
  assert.equal(await f10.getAttribute("data-heat"), "3");
  assert.equal(await f10.getAttribute("data-conflict"), "true");
  await page.keyboard.up("ControlRight");
  await layers.locator('[data-layer="rctrl"]').click();
  await button("Conflicts").click();
  assert.equal(
    await page.locator('[data-key="f1"]').getAttribute("data-dim"),
    "true",
  );
  await f10.click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".control-inspector .bound-card").length === 4,
  );
  assert.equal(await page.locator(".control-inspector .bound-card").count(), 4);
  if (process.env.SC_WORKSPACE_SHOTS)
    await page.screenshot({
      path: process.env.SC_WORKSPACE_SHOTS + "/keyboard-conflict.png",
    });
  await button("Binding list").click();
  await page.getByLabel("Find a binding").fill(keyboardMap + "/jump");
  await page.locator(".action-name").first().click();
  await page
    .getByRole("button", { name: /Restore game default · space/i })
    .click();
  await button("Queue for this computer").click();
  await page
    .getByText("Pending sync with this computer.", { exact: true })
    .waitFor();
  assert.deepEqual(
    (await read(kb)).bindings
      .filter((b) => b.action === "jump")
      .map((b) => b.input),
    ["space"],
  );
  await button("Test mouse").click();
  await layers.locator('[data-layer="lalt"]').click();
  await button("Conflicts").click();
  const side = page.locator('[data-callout="mouse4"]');
  assert.equal(await side.getAttribute("data-tone"), "conflict");
  assert.equal(
    await page.locator('[data-callout="mouse5"]').getAttribute("data-dim"),
    "1",
  );
  await side.getByRole("button").click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".control-inspector .bound-card").length === 2,
  );
  assert.equal(await page.locator(".control-inspector .bound-card").count(), 2);
  await page
    .locator(".diagram-scroll img")
    .first()
    .evaluate((img) => img.decode());
  if (process.env.SC_WORKSPACE_SHOTS)
    await page.screenshot({
      path: process.env.SC_WORKSPACE_SHOTS + "/mouse-conflict.png",
    });
  await layers.locator('[data-layer="none"]').click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".control-inspector .bound-card").length === 0,
  );
  assert.equal(await page.locator(".control-inspector .bound-card").count(), 0);
  await button("Test gamepad").click();
  const picture = page.locator(".diagram-scroll img").first();
  const picker = page.getByLabel("Diagram template");
  await page.waitForFunction(() => document.querySelector(".diagram-scroll img")?.getAttribute("src")?.includes("ps5-dualsense"));
  await picker.selectOption("builtin-xbox-series");
  await page.waitForFunction(() => document.querySelector(".diagram-scroll img")?.getAttribute("src")?.includes("xbox-series"));
  await picker.selectOption("");
  await page.waitForFunction(() => document.querySelector(".diagram-scroll img")?.getAttribute("src")?.includes("ps5-dualsense"));
  await picture.evaluate((img) => img.decode());
  await layers.locator('[data-layer="shoulderl"]').click();
  await button("Conflicts").click();
  const face = page.locator('[data-callout="a"]');
  await page.waitForFunction(
    () =>
      document
        .querySelector('[data-callout="a"]')
        ?.getAttribute("data-tone") === "conflict",
  );
  await face.getByRole("button").click();
  await page
    .locator(".control-inspector .bound-card")
    .filter({ hasText: "player/leanleft" })
    .first()
    .waitFor();
  await button("Conflicts").click();

  await button("Binding list").click();
  await page.getByLabel("Find a binding").fill("default/ui_up");
  await page.locator(".action-name").first().click();
  await page.getByRole("button", { name: /Restore game default/ }).click();
  await button("Queue for this computer").click();
  await page
    .getByText("Pending sync with this computer.", { exact: true })
    .waitFor();
  assert.deepEqual(
    (await read(gamepad)).bindings
      .filter((b) => b.action === "ui_up")
      .map((b) => b.input),
    ["dpad_up", "thumbr_up"],
  );
  await button("All bindings").click();
  const scope = page.getByRole("group", { name: "Filter by device" });
  await scope
    .getByRole("button", { name: "Test keyboard", exact: true })
    .click();
  await page.getByLabel("Find a binding").fill("test_boost");
  assert.equal(await page.locator(".action-row").count(), 0);
  await scope
    .getByRole("button", { name: "Test throttle (JS7)", exact: true })
    .click();
  assert.ok((await page.locator(".action-row").count()) > 0);
  await page.getByLabel("Find a binding").fill("v_afterburner");
  await button("B32 · Test throttle (JS7)").click();
  await page.getByRole("region", { name: "Edit Boost" }).waitFor();
  await page.getByLabel("Mapping tools").click();
  await button("Import mapping").click();
  const imported = {
    ...stick.mapping,
    bindings: [b("fixture", "incoming", "button32")],
    optionsXml: '<future_motion imported="yes"/>',
  };
  await page.getByLabel("Mapping file").setInputFiles({
    name: "fixture.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(imported)),
  });
  await page.getByRole("button", { name: /^Merge ·/ }).click();
  await button("Undo").click();
  await button("Redo").click();
  assert.equal(
    await page
      .getByText("Pending sync with this computer.", { exact: true })
      .count(),
    0,
    "New draft is distinct from the previous queued version",
  );
  await button("Queue reviewed mapping")
    .or(button("Queue for this computer"))
    .click();
  await page
    .getByText("Pending sync with this computer.", { exact: true })
    .waitFor();
  const merged = await read(stick);
  assert.deepEqual(
    merged.bindings.map((b) => b.input),
    [" ", " ", "button32"],
  );
  assert.match(merged.optionsXml, /imported="yes"/);
  const moved = {
    ...stick.mapping,
    bindings: [b("fixture", "incoming", "button7")],
  };
  const concurrent = await client
    .from("mapper_devices")
    .update({ mapping: moved, content_hash: randomBytes(32).toString("hex") })
    .eq("rig_id", rig.id)
    .eq("device_key", stick.device_key);
  assert.ifError(concurrent.error);
  page.once("dialog", (d) => d.accept());
  await button("Clear mappings").click();
  await button("Queue for this computer").click();
  await page.getByText(/Windows has a newer revision/).waitFor();
  assert.deepEqual(await read(stick), merged);
  page.once("dialog", (d) => d.accept());
  await button("Refresh").click();
  await page.getByText(/Conflict: Windows changed/).waitFor();
  await page.locator(".changes summary").click();
  await button("Use Windows for incoming").click();
  await button("Queue reviewed mapping").click();
  await page
    .getByText("Pending sync with this computer.", { exact: true })
    .waitFor();
  assert.equal(
    (await read(stick)).bindings.find((b) => b.action === "incoming").input,
    "button7",
  );
  await page.getByLabel("Mapping tools").click();
  await page.getByRole("button", { name: "Save a library copy" }).click();
  await page.getByText("Saved to your library.").waitFor();
  await button("My library").click();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Test throttle" })
    .getByRole("button", { name: "Edit a copy" })
    .click();
  await page
    .getByRole("heading", { name: "Test throttle (JS7)" })
    .first()
    .waitFor();
  assert.equal(await button("Queue for this computer").count(), 0);
  await button("Back to My library").click();
  await button("New device template").click();
  await button("Start with a blank template").click();
  await page.getByLabel("Template name").fill("Workspace test template");
  assert.equal(await page.getByTestId("tpl-press").count(), 0);
  await page.getByTestId("tpl-save").click();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Workspace test template" })
    .waitFor();
  await page.route("**/api/feedback", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { configured: true } })
      : route.abort(),
  );
  await page.reload();
  await page.getByTestId("feedback-open").click();
  await page.getByRole("dialog", { name: "Send feedback" }).waitFor();
  const bounds = await page.getByTestId("feedback-panel").boundingBox(),
    vp = page.viewportSize();
  assert.ok(
    Math.abs(bounds.x + bounds.width / 2 - vp.width / 2) < 3 &&
      Math.abs(bounds.y + bounds.height / 2 - vp.height / 2) < 3,
    "Feedback opens centered",
  );
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("dialog").count(), 0);
  console.log(
    "PASS shared inputs, action filters, activation, undo/redo, device diagram, curve reset, keyboard restore, per-rig navigation, import, conflict resolution, stale revision protection, private mapping and template editing, centered feedback",
  );
}
