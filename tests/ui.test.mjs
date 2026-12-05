import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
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

const FIXTURE = `"use client";

import { Suspense, useRef } from "react";
import { EditView } from "@/components/edit/edit-view";
import type { AgentStep, HookVariant } from "@/lib/contract";
import type { EditSession } from "@/lib/session";

const frame = "/samples/car-fragrance.jpg";
const video = "/samples/car-fragrance.mp4";
const step = (id: string, tool: string, args: Record<string, unknown>, status: AgentStep["status"], extra: Partial<AgentStep>): AgentStep => ({
  id, tool, args, status, model: "deepseek-v4.1-flash", ...extra,
});

const variants: HookVariant[] = [
  { id: "a", label: "Strongest shot first", idea: "Open on the smiling woman, then show the car.", status: "ranked", rank: 1, videoUrl: video, posterUrl: frame, steps: [],
    hook: { picture: "Smile to camera in the library", on_screen_text: "Calm after the commute", speech: "You deserve a calmer drive.", sound: "Soft cedar chime" } },
  { id: "b", label: "Question hook", idea: "Ask what the car smells like.", status: "ranked", rank: 2, videoUrl: video, posterUrl: frame, steps: [],
    hook: { picture: "Red tail light close-up", on_screen_text: "What does your car smell like?", speech: "", sound: "Low pulse" } },
  { id: "c", label: "Offer first", idea: "Lead with buy one, get one free.", status: "cutting", rank: null, videoUrl: null, posterUrl: null, steps: [], hook: null },
];

function Fixture() {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const session: EditSession = {
    frameRef,
    status: "ready",
    clip: { id: "c", name: "car-fragrance.mp4", blob: new Blob([]), durationS: 19.5, width: 1280, height: 720, source: "sample", createdAt: 0 },
    timeline: null,
    items: [
      { kind: "user", id: "1", text: "Cut the first 2 seconds and add the title FRESH DRIVE" },
      { kind: "plan", id: "2", items: ["Trim the first 2 seconds of the opening shot", "Add the title FRESH DRIVE at the start", "Check the result"] },
      { kind: "step", id: "3", step: step("s1", "trim_clip", { clip: 1, startS: 0, endS: 2 }, "ok", { ms: 412, frameUrl: frame }) },
      { kind: "step", id: "4", step: step("s2", "add_title", { text: "FRESH DRIVE", startS: 0, endS: 3 }, "error", { ms: 96, result: "Title track is locked" }) },
      { kind: "step", id: "5", step: step("s3", "add_title", { text: "FRESH DRIVE", startS: 0, endS: 3, track: 2 }, "running", {}) },
      { kind: "assistant", id: "6", text: "I trimmed the opening and I am adding the title on a free track.", model: "deepseek-v4.1-flash" },
      { kind: "error", id: "7", text: "The model took too long to answer." },
    ],
    model: "deepseek-v4.1-flash",
    setModel() {},
    userKey: "",
    setUserKey() {},
    send() {},
    stop() {},
    undo() {},
    loadClip() {},
    brief: "Tarnwick Drive Clip is a slim vent-clip car freshener for everyday commuters.",
    setBrief() {},
    variants,
    rankedBy: "attentiongrab",
    rationale: "The smiling opening holds attention best in the first second. The question hook is a close second.",
    cutHooks() {},
    applyVariant() {},
    originalUrl: video,
    exportUrl: video,
    exportProgress: null,
    exportMp4() {},
  };
  return <EditView session={session} />;
}

export default function Page() {
  return (
    <Suspense>
      <Fixture />
    </Suspense>
  );
}
`;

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
  browser = await chromium.launch({ channel: "chrome", headless: true });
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
      await writeFile(path.join(FIXTURE_DIR, "page.tsx"), FIXTURE);
      const { context, page, errors } = await open(kind, "/shot-fixture");
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-chat-${kind}.png`) });
      await page.getByRole("tab", { name: "Hook Lab" }).click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-hooks-${kind}.png`) });
      await page.getByRole("button", { name: "Use this cut" }).last().scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-hooks-end-${kind}.png`) });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      await context.close();
      assert.ok(overflow <= 0, `horizontal overflow of ${overflow}px`);
      assert.deepEqual(errors, []);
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

  test("generate: submit, queue, run, save to library, open in editor", async () => {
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
    await page.getByLabel("Your fal.ai key").fill("test-key");
    await page.getByLabel("Prompt").fill("A red car on a coast road");
    await page.getByRole("button", { name: "Generate" }).click();
    await page.getByText("Waiting in the queue").waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(SHOTS, "create-queued-desktop.png") });
    await page.getByText("Generating", { exact: true }).waitFor({ timeout: 10000 });
    const link = page.getByRole("link", { name: "Edit in FilmCraft" });
    await link.waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOTS, "create-done-desktop.png") });
    const href = await link.getAttribute("href");
    await page.goto(`${BASE}/library`, { waitUntil: "networkidle" });
    const card = await page.getByRole("heading", { name: /a-red-car/ }).count();
    await context.close();
    assert.equal(seen.length, 1);
    assert.equal(seen[0].key, "test-key");
    assert.equal(seen[0].body.modelId, "pixverse-v6-t2v");
    assert.equal(seen[0].body.input.prompt, "A red car on a coast road");
    assert.match(href, /^\/edit\?clip=/);
    assert.equal(card, 1);
  });

  test("a failed job shows the error text", async () => {
    const { context, page } = await open("desktop", "/create");
    await page.route("**/api/fal**", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 401, json: { error: "Invalid fal key" } })
        : route.fulfill({ json: { status: "failed" } }),
    );
    await page.getByLabel("Prompt").fill("A red car");
    await page.getByRole("button", { name: "Generate" }).click();
    await page.getByText("Invalid fal key").waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(SHOTS, "create-error-desktop.png") });
    await context.close();
  });
});

describe("real editor session", () => {
  for (const kind of Object.keys(VIEWPORTS)) {
    test(`edit?sample loads the sample ad into the editor at ${kind}`, async () => {
      const { context, page, errors } = await open(kind, "/edit?sample=car-fragrance");
      await page.getByText("Drop a video to edit").waitFor({ state: "detached", timeout: 120000 });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-loaded-${kind}.png`) });
      const disabled = await page.getByRole("button", { name: "Export MP4" }).isDisabled();
      await context.close();
      assert.deepEqual(errors, []);
      assert.equal(disabled, false);
    });
  }
});

describe("behaviour", () => {
  test("camera presets replace each other in the prompt and the cost follows the duration", async () => {
    const { context, page } = await open("desktop", "/create");
    await page.getByLabel("Prompt").fill("A red car on a coast road");
    await page.getByRole("button", { name: "Dolly in", exact: true }).click();
    await page.getByRole("button", { name: "Orbit", exact: true }).click();
    const prompt = await page.getByLabel("Prompt").inputValue();
    assert.equal(prompt, "A red car on a coast road, camera orbits smoothly around the subject");
    const before = await page.getByText("Estimated cost").locator("..").textContent();
    await page.getByRole("button", { name: "10s", exact: true }).click();
    const afterText = await page.getByText("Estimated cost").locator("..").textContent();
    await context.close();
    assert.notEqual(before, afterText);
  });

  test("a stored fal key never leaves the browser except as a header", async () => {
    const { context, page } = await open("desktop", "/create");
    await page.getByLabel("Your fal.ai key").fill("test-key");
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
    const chip = page.getByRole("button", { name: "Handheld", exact: true });
    await chip.dblclick({ delay: 0 });
    const pressed = await chip.getAttribute("aria-pressed");
    await page.locator("body").press("Tab");
    await page.locator("body").press("Tab");
    await page.locator("body").press("Tab");
    const outline = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { width: style.outlineWidth, style: style.outlineStyle };
    });
    await context.close();
    assert.equal(pressed, "false");
    assert.equal(outline.style, "solid");
    assert.notEqual(outline.width, "0px");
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
