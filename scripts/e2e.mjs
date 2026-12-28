// Browser end-to-end test in local mode. Start the app first (npm run build && npm start).
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = "test-artifacts";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error" && !/ERR_|Failed to load resource|tradingview/i.test(m.text())) errors.push(m.text()); });
page.on("dialog", (d) => d.accept());
const go = async (p) => { await page.goto(BASE + p); await page.getByRole("heading", { level: 1 }).waitFor(); };
const step = (s) => console.log("✓", s);
const text = () => page.locator("main").innerText();

await go("/settings");
await page.getByLabel("Starting balance").fill("10000");
await page.getByRole("button", { name: "Save", exact: true }).click();
await page.getByText("Saved").waitFor();
step("starting balance saved");

await go("/risk");
await page.getByLabel("Risk per trade ($)").fill("100");
await page.getByLabel("Daily loss limit ($)").fill("200");
await page.getByRole("button", { name: "Save rules" }).click();
await page.getByText("Saved").waitFor();
await page.getByLabel("Entry", { exact: true }).fill("21000");
await page.getByLabel("Stop", { exact: true }).fill("20980");
assert.match(await text(), /2 contracts/);
await page.getByLabel("Risk dollars").fill("500");
await page.getByText(/above your \$100 per-trade limit/).waitFor();
step("risk calculator sizes and warns");

await go("/strategies");
await page.getByRole("button", { name: "+ New strategy" }).click();
await page.getByLabel("Name").fill("ORB test");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
await page.getByRole("dialog").locator('input[type="file"]').setInputFiles({ name: "s.png", mimeType: "image/png", buffer: png });
await page.getByRole("dialog").getByRole("img").waitFor();
await page.getByRole("button", { name: "Save", exact: true }).click();
await page.getByRole("dialog").waitFor({ state: "detached" });
await page.getByRole("heading", { name: "ORB test" }).waitFor();
step("strategy with screenshot created");

await go("/journal?new=1");
const dlg = page.getByRole("dialog");
await dlg.getByLabel("Entry price").fill("21000");
await dlg.getByLabel("Stop loss").fill("20980");
await dlg.getByLabel("Take profit").fill("21040");
await dlg.getByLabel("Position size").fill("2");
await dlg.getByLabel("Exit price").fill("21030");
await dlg.getByLabel("Strategy").selectOption({ label: "ORB test" });
await dlg.getByLabel("Reason for entering").fill("=cmd breakout");
await dlg.getByRole("button", { name: "Save trade" }).click();
await dlg.getByText("A closed trade needs an exit time.").waitFor();
const local = (ms) => { const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
await dlg.getByLabel("Exit time (blank = open)").fill(local(Date.now() + 60_000));
await dlg.getByRole("button", { name: "Save trade" }).click();
await dlg.waitFor({ state: "detached" });
await page.reload();
await page.getByText("+$120.00").first().waitFor();
step("trade recorded, validated, persisted across reload");

await page.getByRole("button", { name: "Review" }).click();
await page.getByRole("button", { name: "Edit" }).click();
await dlg.getByLabel("Exit price").fill("20990");
await dlg.getByRole("button", { name: "Save changes" }).click();
await page.keyboard.press("Escape");
await page.getByText("−$40.00").first().waitFor();
await page.getByLabel("Search").fill("zzzz");
await page.getByText("No trades match.").waitFor();
await page.getByLabel("Search").fill("breakout");
await page.getByRole("button", { name: "Review" }).waitFor();
step("trade edited, searched and filtered");

await go("/");
assert.match(await text(), /\$9,960\.00/);
step("dashboard balance follows the journal");

await go("/reports");
let [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
assert.match(readFileSync(await d.path(), "utf8"), /"'=cmd breakout"/);
[d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export PDF" }).click()]);
assert.equal(readFileSync(await d.path()).subarray(0, 4).toString(), "%PDF");
step("CSV and PDF export");

await go("/goals");
assert.match(await text(), /No targets yet/);
await page.getByLabel("Annual profit target ($)").fill("12,000");
await page.getByRole("button", { name: "Save goals" }).click();
await page.getByText(/\$12,000\.00 remaining/).waitFor();
step("goals saved with no assumed targets");

await go("/psychology");
await page.getByRole("button", { name: "Save check-in" }).click();
await page.getByText("Saved").waitFor();
await page.getByRole("button", { name: "After" }).click();
await page.getByRole("radio", { name: "yes" }).click();
await page.getByRole("button", { name: "Save check-in" }).click();
await page.getByText("Saved").waitFor();
step("pre and post check-ins");

await go("/coach");
assert.match(await text(), /confidence: low/);
await page.getByRole("button", { name: "Generate review" }).click();
await page.getByRole("alert").filter({ hasText: "ANTHROPIC_API_KEY" }).waitFor();
step("coach runs locally; AI review reports missing key");

await go("/tradingview");
await page.getByRole("button", { name: "Log test alert" }).click();
await page.getByRole("cell", { name: "BUY" }).waitFor();
step("test alert logged");

await go("/settings");
[d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
const backup = readFileSync(await d.path(), "utf8");
assert.equal(JSON.parse(backup).trades.length, 1);

await go("/journal");
await page.getByRole("button", { name: "Review" }).click();
await page.getByRole("button", { name: "Delete" }).click();
await page.getByText("Record your first trade.").waitFor();
await go("/settings");
await page.locator('input[accept="application/json"]').setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(backup) });
await page.getByText("Import complete").waitFor();
step("delete, backup and restore");

const api = page.request;
const futures = await (await api.get(`${BASE}/api/market?symbol=NQ&interval=5m`)).json();
assert.equal(futures.status, "simulated");
const bad = await api.post(`${BASE}/api/webhooks/tradingview`, { data: { symbol: "X" } });
assert.equal(bad.status(), 400);
const noDb = await api.post(`${BASE}/api/webhooks/tradingview`, { data: { token: "a".repeat(48), symbol: "X", action: "buy" } });
assert.equal(noDb.status(), 503);
step("API: futures labelled simulated; webhook rejects bad input");

await page.getByRole("button", { name: "Open demo" }).click();
await go("/");
await page.getByText("DEMO MODE · sample data").waitFor();
assert.doesNotMatch(await text(), /\$9,960\.00/);
await page.waitForTimeout(3500);
await page.screenshot({ path: `${OUT}/dashboard.png` });
for (const p of ["/markets", "/journal", "/coach", "/goals", "/psychology", "/strategies", "/risk", "/tradingview", "/reports", "/settings"]) {
  await go(p);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}${p}.png` });
}
await page.getByRole("button", { name: "Exit demo" }).click();
await go("/");
await page.getByText("$9,960.00").first().waitFor();
step("demo mode is separate from personal data");

for (const [w, h] of [[390, 844], [820, 1180]]) {
  await page.setViewportSize({ width: w, height: h });
  for (const p of ["/", "/markets", "/journal", "/coach", "/goals", "/psychology", "/strategies", "/risk", "/tradingview", "/reports", "/settings"]) {
    await go(p);
    await page.waitForTimeout(500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `${p} overflows by ${overflow}px at ${w}`);
  }
  await go("/");
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}/mobile-${w}.png` });
}
step("no horizontal overflow at phone and tablet widths");

writeFileSync(`${OUT}/errors.json`, JSON.stringify(errors, null, 1));
console.log("page errors:", errors.length, errors.slice(0, 8));
await browser.close();
