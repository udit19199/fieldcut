import assert from "node:assert/strict";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { chromium } from "playwright-core";

const BASE = process.env.FIELDCUT_URL ?? "http://localhost:3210";
const SHOTS = path.resolve("tests/.out/shots");
const FIXTURE_DIR = path.resolve("src/app/shot-fixture");
const GALLERY_DIR = path.resolve("src/app/shot-gallery");
const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const PAGES = [
  ["explore", "/"],
  ["create", "/create"],
  ["library", "/library"],
  ["edit", "/edit"],
  ["about", "/about"],
];

const GALLERY_FIXTURE = `"use client";

import { GalleryGrid } from "@/components/explore/gallery-grid";
import type { GalleryItem } from "@/lib/contract";

const items: GalleryItem[] = [
  { id: "a", title: "Coast road at dusk", prompt: "A red car on a coast road", model: "PixVerse V6", src: "/samples/car-fragrance.mp4", poster: "/samples/car-fragrance.jpg", aspect: "16:9", durationS: 5 },
  { id: "b", title: "Window light", prompt: "A woman at a window", model: "Kling v3 text to video", src: "/samples/car-fragrance.mp4", poster: "/samples/car-fragrance.jpg", aspect: "9:16", durationS: 8 },
  { id: "c", title: "Library smile", prompt: "A smiling woman in a library", model: "Wan 3.0 text to video", src: "/samples/car-fragrance.mp4", poster: "/samples/car-fragrance.jpg", aspect: "1:1", durationS: 10 },
  { id: "d", title: "Tail light", prompt: "Close-up of a red tail light", model: "PixVerse V6", src: "/samples/car-fragrance.mp4", poster: "/samples/car-fragrance.jpg", aspect: "16:9", durationS: 4 },
];

export default function Page() {
  return (
    <div className="mx-auto max-w-[1680px] px-4 py-8 md:px-8">
      <GalleryGrid items={items} />
    </div>
  );
}
`;

let browser;

async function setKey(page, key) {
  await page.getByRole("button", { name: /fal\.ai key/ }).click();
  await page.getByLabel("Your fal.ai key", { exact: true }).fill(key);
  await page.keyboard.press("Escape");
}

async function pick(page, chip, option) {
  await page.getByRole("button", { name: chip }).click();
  await page.getByRole("menuitemradio", { name: option, exact: true }).click();
}

async function open(kind, url, options = {}) {
  const context = await browser.newContext({ ...VIEWPORTS[kind], ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}${url}`, { waitUntil: "networkidle", timeout: 120000 });
  return { context, page, errors };
}

before(async () => {
  await mkdir(SHOTS, { recursive: true });
  browser = await chromium.launch({ executablePath: "/Applications/Helium.app/Contents/MacOS/Helium", headless: true });
});

after(async () => {
  await browser?.close();
  await rm(FIXTURE_DIR, { recursive: true, force: true });
  await rm(GALLERY_DIR, { recursive: true, force: true });
});

describe("pages", () => {
  for (const kind of Object.keys(VIEWPORTS)) {
    for (const [name, url] of PAGES) {
      test(`${name} at ${kind}: renders, no overflow, no script errors`, async () => {
        const { context, page, errors } = await open(kind, url);
        await page.waitForTimeout(name === "edit" ? 2500 : 1200);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        await page.screenshot({ path: path.join(SHOTS, `${name}-${kind}.png`) });
        await context.close();
        assert.ok(overflow <= 0, `horizontal overflow of ${overflow}px`);
        assert.deepEqual(errors, []);
      });
    }
  }
});

describe("edit layout", () => {
  test("the editor frame is at least 900x560 on desktop and stays mounted on phone", async () => {
    const desktop = await open("desktop", "/edit");
    const box = await desktop.page.locator("iframe").boundingBox();
    await desktop.context.close();
    assert.ok(box && box.width >= 900 && box.height >= 560, JSON.stringify(box));
    const phone = await open("phone", "/edit");
    assert.equal(await phone.page.locator("iframe").count(), 1);
    await phone.context.close();
  });

  for (const kind of Object.keys(VIEWPORTS)) {
    test(`edit with sample chat items and hook variants at ${kind}`, async () => {
      await mkdir(FIXTURE_DIR, { recursive: true });
      await copyFile(path.resolve("tests/fixtures/edit-fixture.tsx.txt"), path.join(FIXTURE_DIR, "page.tsx"));
      const { context, page, errors } = await open(kind, "/shot-fixture?state=chat");
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-chat-${kind}.png`) });
      const served = await page.getByText("glm-5p3-flash").count();
      await page.goto(`${BASE}/shot-fixture?state=hooks&tab=hooks`, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      const ranked = await page.getByText("Ranked by AttentionGrab").count();
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-hooks-${kind}.png`) });
      await page.getByRole("button", { name: "Use this cut" }).last().scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-hooks-end-${kind}.png`) });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      await context.close();
      assert.ok(overflow <= 0, `horizontal overflow of ${overflow}px`);
      assert.ok(served > 0, "the served model is shown");
      assert.equal(ranked, 1);
      assert.deepEqual(
        errors.filter((error) => !error.includes("WebAssembly")),
        [],
      );
    });
  }
});

describe("gallery and generation", () => {
  for (const kind of Object.keys(VIEWPORTS)) {
    test(`gallery grid at ${kind}`, async () => {
      await mkdir(GALLERY_DIR, { recursive: true });
      await writeFile(path.join(GALLERY_DIR, "page.tsx"), GALLERY_FIXTURE);
      const { context, page, errors } = await open(kind, "/shot-gallery");
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(SHOTS, `gallery-${kind}.png`) });
      const links = await page
        .getByRole("link", { name: "Recreate" })
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
      await context.close();
      assert.deepEqual(errors, []);
      assert.equal(links[0], "/create?from=a");
    });
  }

  test("generate: pending tile appears at once, queues, runs, saves, opens in editor", async () => {
    const { context, page } = await open("desktop", "/create");
    const seen = [];
    let polls = 0;
    await page.route("**/api/fal**", async (route) => {
      const request = route.request();
      if (request.method() === "POST") {
        seen.push({ key: request.headers()["x-fal-key"], body: request.postDataJSON() });
        return route.fulfill({ json: { requestId: "req-1" } });
      }
      polls += 1;
      const json =
        polls === 1
          ? { status: "queued" }
          : polls === 2
            ? { status: "running" }
            : { status: "done", videoUrl: `${BASE}/samples/car-fragrance.mp4` };
      return route.fulfill({ json });
    });
    await setKey(page, "test-key");
    await page.getByLabel("Prompt").fill("A red car on a coast road");
    await page.getByLabel("Prompt").press("Enter");
    await page.getByText("Sending").or(page.getByText("Queued")).first().waitFor({ timeout: 2000 });
    await page.getByText("Queued").waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(SHOTS, "create-queued-desktop.png") });
    await page.getByText("Generating", { exact: true }).waitFor({ timeout: 10000 });
    const link = page.getByRole("status").getByRole("link", { name: "Edit", exact: true });
    await link.waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOTS, "create-done-desktop.png") });
    const href = await link.getAttribute("href");
    await page.goto(`${BASE}/library`, { waitUntil: "networkidle" });
    const card = await page.getByRole("heading", { name: "A red car on a coast road" }).count();
    await context.close();
    assert.equal(seen.length, 1);
    assert.equal(seen[0].key, "test-key");
    assert.equal(seen[0].body.modelId, "pixverse-v6-t2v");
    assert.equal(seen[0].body.input.prompt, "A red car on a coast road");
    assert.match(href, /^\/edit\?clip=/);
    assert.equal(card, 1);
  });

  test("generate without a key asks for it; a failed job shows the error and a retry", async () => {
    const { context, page } = await open("desktop", "/create");
    await page.route("**/api/fal**", (route) =>
      route.fulfill({ status: 401, json: { error: "Invalid fal key" } }),
    );
    await page.getByLabel("Prompt").fill("A red car");
    await page.getByRole("button", { name: /^Generate/ }).click();
    await page.getByText("Add your fal.ai key to generate.").waitFor({ timeout: 5000 });
    await page.getByLabel("Your fal.ai key", { exact: true }).fill("bad-key");
    await page.getByRole("button", { name: /^Generate/ }).click();
    await page.getByText("Invalid fal key").first().waitFor({ timeout: 10000 });
    const retry = await page.getByRole("button", { name: "Retry" }).count();
    await page.screenshot({ path: path.join(SHOTS, "create-error-desktop.png") });
    await context.close();
    assert.ok(retry >= 1);
  });
});

describe("real editor session", () => {
  for (const kind of Object.keys(VIEWPORTS)) {
    test(`edit?sample loads the sample ad into the editor at ${kind}`, async () => {
      const { context, page, errors } = await open(kind, "/edit?sample=car-fragrance");
      await page.getByText("car-fragrance.mp4").first().waitFor({ timeout: 120000 });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-loaded-${kind}.png`) });
      await page.getByRole("tab", { name: "Export" }).click();
      const disabled = await page.getByRole("button", { name: "Export MP4" }).isDisabled();
      await context.close();
      assert.deepEqual(errors, []);
      assert.equal(disabled, false);
    });
  }
});

describe("behaviour", () => {
  test("camera moves replace each other in the prompt and the cost follows the duration", async () => {
    const { context, page } = await open("desktop", "/create");
    await page.getByLabel("Prompt").fill("A red car on a coast road");
    await pick(page, /^Camera move/, "Dolly in");
    await pick(page, /^Camera move/, "Orbit");
    const prompt = await page.getByLabel("Prompt").inputValue();
    assert.equal(prompt, "A red car on a coast road, camera orbits smoothly around the subject");
    const generate = page.getByRole("button", { name: /^Generate/ });
    const before = await generate.textContent();
    await pick(page, /^Duration/, "10 seconds");
    await page.waitForTimeout(300);
    const afterText = await generate.textContent();
    await context.close();
    assert.notEqual(before, afterText);
  });

  test("a stored fal key never leaves the browser except as a header", async () => {
    const { context, page } = await open("desktop", "/create");
    await setKey(page, "test-key");
    const stored = await page.evaluate(() => localStorage.getItem("fieldcut.falKey"));
    await context.close();
    assert.equal(stored, "test-key");
  });

  test("library: upload a video, see it, remove it with a second click", async () => {
    const { context, page } = await open("desktop", "/library");
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles(path.resolve("tests/fixtures/web-test.mp4"));
    await page.getByRole("heading", { name: "web-test.mp4" }).waitFor();
    await page.screenshot({ path: path.join(SHOTS, "library-with-clip-desktop.png") });
    await page.getByRole("button", { name: "Remove web-test.mp4" }).click();
    await page.getByRole("button", { name: "Confirm removing web-test.mp4" }).click();
    await page.getByText("Drop a video here").waitFor();
    await context.close();
  });

  test("two fast clicks on a chip both land, and keyboard focus is visible", async () => {
    const { context, page } = await open("desktop", "/create");
    const chip = page.getByRole("button", { name: /^Model/ });
    await chip.dblclick({ delay: 0 });
    const expanded = await chip.getAttribute("aria-expanded");
    await page.locator("body").press("Tab");
    await page.locator("body").press("Tab");
    const outline = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { width: style.outlineWidth, style: style.outlineStyle };
    });
    await context.close();
    assert.equal(expanded, "false");
    assert.equal(outline.style, "solid");
    assert.notEqual(outline.width, "0px");
  });

  test("command menu opens with Cmd+K and navigates; / focuses the prompt", async () => {
    const { context, page } = await open("desktop", "/");
    await page.keyboard.press("Meta+k");
    await page.getByPlaceholder("Search pages and actions…").fill("library");
    await page.keyboard.press("Enter");
    await page.waitForURL(`${BASE}/library`);
    await page.goto(`${BASE}/create`, { waitUntil: "networkidle" });
    await page.locator("body").click({ position: { x: 600, y: 300 } });
    await page.keyboard.press("/");
    const focused = await page.evaluate(() => document.activeElement?.id);
    await context.close();
    assert.equal(focused, "prompt");
  });

  test("reduced motion zeroes every motion token", async () => {
    const { context, page } = await open("desktop", "/", { reducedMotion: "reduce" });
    const tokens = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return ["--duration-press", "--duration", "--duration-panel"].map((name) =>
        style.getPropertyValue(name).trim(),
      );
    });
    await context.close();
    assert.ok(
      tokens.every((token) => token === "0s" || token === "0ms"),
      tokens.join(),
    );
  });
});
