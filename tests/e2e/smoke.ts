import { strict as assert } from "node:assert";
import type { Page } from "playwright";
import { NAV, until } from './kit.mts';
export default async function smoke(page: Page, url: string, errors: string[]) {
  // the site opens on the home page; a workspace is created from the puzzles grid
  await page.goto(url, NAV);
  await page.waitForSelector('#app[data-ready="true"]');
  assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1);
  await page.getByRole("link", { name: "open puzzles »", exact: true }).click();
  await page.getByRole("link", { name: "3×3×3", exact: true }).click();
  await page.getByRole("button", { name: "create workspace »", exact: true }).click();
  await page.locator(".sequences").waitFor();
  assert.match(new URL(page.url()).pathname, /^\/workspace\/[0-9a-f-]{36}$/);
  assert.equal(
    await page.getByRole("region", { name: "sequences", exact: true }).count(),
    1,
  );
  assert.equal(
    await page.getByRole("region", { name: "cube view", exact: true }).count(),
    1,
  );
  await page.locator(".library").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "new sequence", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Sequence notation" });
  await editor.waitFor({ state: "visible" });
  await editor.fill("R U R' U'");
  assert.equal(
    await page.getByTestId("expanded-turns").getByRole("button").count(),
    4,
  );
  await page.getByRole("button", { name: "Next turn", exact: true }).click();
  assert.equal(await page.getByTestId("step-counter").textContent(), "01/04");
  await page.getByRole("button", { name: "analytics", exact: true }).click();
  assert.equal(await page.getByTestId("step-counter").textContent(), "01/04");
  const cubeWell = page.getByTestId("cube-well");
  await cubeWell.scrollIntoViewIfNeeded();
  const wellBox = (await cubeWell.boundingBox())!;
  await cubeWell.click({
    position: {
      x: Math.round(wellBox.width * 0.5),
      y: Math.round(wellBox.height * 0.5),
    },
  });
  await page.waitForSelector('[data-testid="piece-swatches"][data-sticker-id]');
  await page
    .getByRole("textbox", { name: "Sticker label", exact: true })
    .fill("alpha");
  assert.equal(
    await page
      .getByRole("textbox", { name: "Sticker label", exact: true })
      .inputValue(),
    "α",
  );
  await page.getByRole("button", { name: "analytics", exact: true }).click();
  assert.equal(await page.getByTestId("step-counter").textContent(), "01/04");
  await editor.fill("R R'");
  await page.getByRole("button", { name: "simplify", exact: true }).click();
  assert.equal(await page.getByTestId("simplified-turns").isVisible(), true);
  assert.equal(await page.getByTestId("step-counter").textContent(), "00/00");
  await page.getByRole("button", { name: "simplify", exact: true }).click();
  await editor.fill("(");
  assert.equal(
    await page.getByRole("button", { name: "Play", exact: true }).isDisabled(),
    true,
  );
  assert.equal(
    await page.getByTestId("cube-well").getAttribute("data-stale"),
    "true",
  );
  await page.reload(NAV);
  await page.waitForSelector('#app[data-ready="true"]');
  assert.equal(await editor.inputValue(), "(");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  assert.equal(
    await editor.getAttribute("aria-describedby"),
    "sequence-diagnostic",
  );
  const entryName = `ui invalid ${crypto.randomUUID()}`;
  await page.getByRole("textbox", { name: "Sequence name" }).fill(entryName);
  await page.getByRole("tab", { name: "Open library" }).click();
  const row = page.locator(".library-row").filter({
    has: page.getByRole("cell", { name: entryName, exact: true }),
  });
  await row.waitFor();
  assert.equal(await row.getAttribute("aria-selected"), "true");
  const diagnostic = row.locator(".row-error");
  assert.equal((await diagnostic.textContent())?.startsWith("■ "), true);
  assert.equal(
    await diagnostic.evaluate((e) => getComputedStyle(e).textAlign),
    "right",
  );
  const nameBox = (await row.locator(".row-name").boundingBox())!;
  const diagBox = (await diagnostic.boundingBox())!;
  assert.ok(
    Math.abs(diagBox.y - nameBox.y) < 12,
    "error sits on the same row as the entry name",
  );
  assert.equal(
    (await row.locator(".row-status").textContent())?.includes("■"),
    false,
  );
  await row.focus();
  await page.getByRole("button", { name: "new sequence", exact: true }).focus();
  assert.equal(await row.getAttribute("aria-selected"), "true");
  assert.equal(
    await row.evaluate((e) => e.classList.contains("is-selected")),
    true,
  );
  await row.click();
  await page.getByRole("tab", { name: "Open library" }).click();
  assert.equal(await row.getAttribute("aria-selected"), "true");
  // ?reset=1 starts from scratch: local storage and the furl-v1 database are wiped, and the flag leaves the URL
  // workspaces live in IndexedDB since issue 0030; the open tabs stay device-local under furl.workspace-tabs.v1:<id>
  const tabsKey = () => Object.keys(localStorage).filter((k) => k.startsWith("furl.workspace-tabs.v1:"));
  const deviceId = () => new Promise<string>((resolve) => { const r = indexedDB.open("furl-v1", 1); r.onsuccess = () => { const db = r.result; const g = db.transaction("local").objectStore("local").get("state"); g.onsuccess = () => { db.close(); resolve(g.result?.deviceId); }; }; });
  const deviceBefore = await page.evaluate(deviceId);
  assert.ok(deviceBefore, "the local database holds a device id before reset");
  const workspaceId = new URL(page.url()).pathname.split("/")[2];
  assert.ok(workspaceId, "the entry is open inside a workspace");
  // the open tab, with the recovered entry, is stored in this workspace's own envelope
  const envelope = await until(
    "recovered entry stored in the workspace's tab envelope",
    () => page.evaluate((key) => localStorage.getItem(key), `furl.workspace-tabs.v1:${workspaceId}`),
    (value) => value !== null && value.includes(entryName),
  );
  assert.ok(envelope?.includes(entryName));
  await page.goto(new URL("?reset=1", page.url()).href, NAV);
  await page.waitForSelector('#app[data-ready="true"]');
  assert.equal(new URL(page.url()).searchParams.has("reset"), false, "reset flag stripped from the URL");
  assert.equal(new URL(page.url()).pathname, "/", "reset returns to the home page");
  assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1);
  assert.deepEqual(await page.evaluate(tabsKey), [], "reset wipes the saved tabs");
  // the local database is recreated with a new device id; synced server rows may return at the next sync
  const deviceAfter = await page.evaluate(deviceId);
  assert.ok(deviceAfter, "the recreated local database holds a device id");
  assert.notEqual(deviceAfter, deviceBefore, "reset wipes the local database");
  assert.equal(await page.evaluate(() => localStorage.getItem("furl.tabs.v1")), null);
  // ?reset=1 must also finish while a second tab still holds the database open
  const other = await page.context().newPage();
  try {
    await other.goto(page.url(), NAV);
    await other.waitForSelector('#app[data-ready="true"]');
    await page.goto(new URL("?reset=1", page.url()).href, NAV);
    await page.waitForSelector('#app[data-ready="true"]', { timeout: 10000 });
    assert.equal(new URL(page.url()).searchParams.has("reset"), false, "reset flag stripped with another tab open");
  } finally {
    await other.close();
  }
  assert.deepEqual(errors, []);
}
