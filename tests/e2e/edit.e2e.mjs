import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { chromium } from "playwright-core";

import { startFakeFal } from "../../scripts/fake-fal.mjs";
import { browserOptions } from "../browser.mjs";
import { BASE, E2E, FAKE_FAL_PORT, newPage, videoSeconds, waitForEditor } from "./helpers.mjs";

const OUT = path.resolve("tests/.out/e2e");
const INSTRUCTION =
  "Trim the first second, add a slow punch-in from 100% to 115%, grade it warmer, and add the title FIELDCUT for the first 2 seconds";

let browser;
let fakeFal;

before(async () => {
  if (!E2E) {
    return;
  }
  await mkdir(OUT, { recursive: true });
  browser = await chromium.launch(browserOptions);
  fakeFal = await startFakeFal({ port: FAKE_FAL_PORT }).catch((error) => {
    if (error.code !== "EADDRINUSE") {
      throw error;
    }
    return null;
  });
});

after(async () => {
  await browser?.close();
  await new Promise((resolve) => (fakeFal ? fakeFal.close(resolve) : resolve()));
});

describe("generate, edit, export", { skip: !E2E }, () => {
  test("a generated clip is edited by the chat model and exported as an MP4", async () => {
    const { context, page, errors } = await newPage(browser, { falKey: "fake" });
    let mediaUrl = null;
    page.on("response", async (res) => {
      if (res.url().includes("/api/fal") && res.ok()) {
        mediaUrl = (await res.json()).videoUrl ?? mediaUrl;
      }
    });

    await page.goto(`${BASE}/create?model=pixverse-v6-t2v&duration=5&aspect=16:9&resolution=540p`);
    await page.getByPlaceholder("Describe the shot…").fill("A red car on a coast road at dusk");
    await page.getByRole("button", { name: "Generate" }).click();
    const edit = page.locator('a[href*="/edit?clip="]').first();
    await edit.waitFor({ timeout: 120_000 });
    assert.ok(
      mediaUrl,
      "fal proxy returned no video URL; start the app with FAL_BASE_URL pointing at the fake",
    );
    const sourceSeconds = await videoSeconds(page, mediaUrl);

    await edit.click();
    const box = await waitForEditor(page);
    await page.waitForTimeout(3000);
    await box.fill(INSTRUCTION);
    await box.press("Enter");
    await page.getByRole("button", { name: "Stop" }).waitFor({ timeout: 15_000 });
    await page.getByRole("button", { name: "Stop" }).waitFor({ state: "detached", timeout: 300_000 });
    await page.screenshot({ path: path.join(OUT, "edit-after-chat.png") });

    await page.getByRole("tab", { name: "Export" }).click();
    await page.getByRole("button", { name: "Export MP4" }).click();
    const download = page.getByRole("link", { name: /Download/ });
    await download.waitFor({ timeout: 180_000 });
    const href = await download.getAttribute("href");
    assert.ok(href);
    const bytes = Buffer.from(
      await page.evaluate(async (url) => [...new Uint8Array(await (await fetch(url)).arrayBuffer())], href),
    );
    await writeFile(path.join(OUT, "export.mp4"), bytes);
    const exportedSeconds = await videoSeconds(page, href);
    await context.close();

    assert.deepEqual(errors, []);
    assert.equal(bytes.subarray(4, 8).toString("latin1"), "ftyp");
    assert.ok(bytes.length > 10_000, `export is ${bytes.length} bytes`);
    assert.ok(
      exportedSeconds < sourceSeconds - 0.5,
      `export is ${exportedSeconds} s, source is ${sourceSeconds} s; the trim did not apply`,
    );
  });
});
