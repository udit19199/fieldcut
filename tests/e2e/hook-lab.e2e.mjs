import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { chromium } from "playwright-core";

import { browserOptions } from "../browser.mjs";
import { BASE, E2E, newPage } from "./helpers.mjs";

const OUT = path.resolve("tests/.out/e2e");

let browser;

before(async () => {
  if (!E2E) {
    return;
  }
  await mkdir(OUT, { recursive: true });
  browser = await chromium.launch(browserOptions);
});

after(async () => {
  await browser?.close();
});

describe("Hook Lab", { skip: !E2E }, () => {
  test("three openings are written, cut and ranked on the sample advert", async () => {
    const { context, page, errors } = await newPage(browser);
    await page.goto(`${BASE}/edit?sample=car-fragrance&lab=1`);
    const ranked = page.getByText(/^Ranked by (AttentionGrab|open model)/);
    await ranked.waitFor({ timeout: 600_000 });
    await page.screenshot({ path: path.join(OUT, "hook-lab.png"), fullPage: true });
    const notRanked = await page.getByText("Not ranked").count();
    const videos = await page
      .locator("video")
      .evaluateAll((list) => list.filter((video) => video.readyState > 0 && video.duration > 0).length);
    await context.close();

    assert.deepEqual(errors, []);
    assert.equal(notRanked, 0);
    assert.ok(videos >= 3, `${videos} playable previews`);
  });
});
