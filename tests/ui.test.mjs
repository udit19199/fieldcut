import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { chromium } from "playwright-core";

import { browserOptions, newContext } from "./browser.mjs";

const BASE = process.env.FIELDCUT_URL ?? "http://localhost:3210";
const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

let browser;

const hydrated = (page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll("button, textarea")].every((element) =>
      Object.keys(element).some((key) => key.startsWith("__reactFiber")),
    ),
  );

async function open(kind, url, options = {}) {
  const context = await newContext(browser, BASE, { ...VIEWPORTS[kind], ...options });
  await context.route("**/api/relay/**", (route) => route.fulfill({ json: { command: null, client: null } }));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}${url}`, { waitUntil: "networkidle", timeout: 120_000 });
  await hydrated(page);
  return { context, page, errors };
}

before(async () => {
  browser = await chromium.launch(browserOptions);
});

after(async () => {
  await browser?.close();
});

test("edit?sample loads the sample ad into the editor and the export is available", async () => {
  const { context, page, errors } = await open("desktop", "/edit?sample=car-fragrance");
  await page.getByText("car-fragrance.mp4").first().waitFor({ timeout: 120_000 });
  await page.waitForTimeout(2500);
  await page.getByRole("tab", { name: "Export" }).click();
  const disabled = await page.getByRole("button", { name: "Export MP4" }).isDisabled();
  await context.close();
  assert.deepEqual(errors, []);
  assert.equal(disabled, false);
});
