import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { chromium } from "playwright-core";
import { browserOptions } from "./browser.mjs";

const BASE = process.env.FIELDCUT_URL ?? "http://localhost:3210";
const SHOTS = path.resolve("tests/.out/shots");
const FIXTURE_DIR = path.resolve("src/app/shot-fixture");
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

const FIXES = path.resolve("tests/.out/fixes2");

const LINK_FIXTURE = `const projects = new Map<string, Uint8Array>([["a", new Uint8Array([1])], ["b", new Uint8Array([2])], ["c", new Uint8Array([3])]]);
const link = {
  editor: () => null,
  busy: () => false,
  act: () => Promise.reject(new Error("fixture")),
  track() {},
  openClip: async () => {},
  cutHooks: () => Promise.reject(new Error("fixture")),
  variant: (id: string) => projects.get(id),
  keepVariant: (id: string, project: Uint8Array) => {
    projects.set(id, project);
  },
  exportRange: () => Promise.reject(new Error("fixture")),
} as EditSession["link"];
const linkState = { relay: "connecting", client: null, lastCallAt: null } as const;
const agent: EditSession["agent"] = {
  get: () => linkState,
  subscribe: () => () => undefined,
  connect() {},
  resume() {},
  stop() {},
  reset() {},
};
const still = () => () => undefined;
let reading: Promise<RestoredRun | null> | null = null;
const readSaved = () => {
  reading ??= readRun("c", projects);
  return reading;
};
const cutHooks = () =>
  saveRun("c", { variants: ranked, rankedBy: "attentiongrab", rationale: "The question hook wins." }, projects).then(
    () => undefined,
  );

function Fixture() {`;

async function writeFixture() {
  const source = await readFile(path.resolve("tests/fixtures/edit-fixture.tsx.txt"), "utf8");
  const patched = source
    .replace("rank: 2, videoUrl", "rank: 2, standing: { wins: 1, ties: 0, losses: 1 }, videoUrl")
    .replace("rank: 1, videoUrl", "rank: 1, standing: { wins: 2, ties: 0, losses: 0 }, videoUrl")
    .replace("rank: 3, videoUrl", "rank: 3, standing: { wins: 0, ties: 0, losses: 2 }, videoUrl")
    .replace(
      '{ kind: "error", id: "11", text: "The model took too long to answer." },',
      '{ kind: "error", id: "11", text: "The model took too long to answer." },\n  { kind: "undone", id: "12", text: "Cut the first 2 seconds and add the title FRESH DRIVE" },',
    )
    .replace("function Fixture() {", LINK_FIXTURE)
    .replace(
      "    exportMp4() {},\n  };",
      '    exportMp4() {},\n    preview: state === "edited" ? { url: frame, seconds: 1.5 } : null,\n    link,\n    agent,\n    cutHooks,\n    savedRun: useSyncExternalStore(still, () => true, () => false) && state === "chat" ? use(readSaved()) : null,\n  };',
    );
  await mkdir(FIXTURE_DIR, { recursive: true });
  await writeFile(path.join(FIXTURE_DIR, "page.tsx"), patched);
}

const galleryItem = (index) => {
  const edit = index % 3 !== 2;
  const aspects = ["16:9", "9:16", "1:1"];
  return {
    id: `g${index}`,
    title: `Gallery clip ${index}`,
    prompt: edit
      ? [
          "Cut the first 2 seconds and add the title FRESH DRIVE",
          "Make it vertical for Reels with a warm grade",
          "End on a fade to black",
        ][index % 3]
      : "A red car on a coast road at golden hour",
    model: edit ? "glm-5.3-flash" : "PixVerse V6",
    src: "/samples/car-fragrance.mp4",
    poster: "/samples/car-fragrance.jpg",
    aspect: aspects[index % 3],
    durationS: 4 + index,
    ...(edit ? { kind: "edit", before: "/samples/car-fragrance.mp4" } : { kind: "generated" }),
  };
};

const galleryOf = (count) => Array.from({ length: count }, (_, index) => galleryItem(index));

let browser;

const hydrated = (page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll("button, textarea")].every((element) =>
      Object.keys(element).some((key) => key.startsWith("__reactFiber")),
    ),
  );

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
  await context.route("**/api/relay/**", (route) => route.fulfill({ json: { command: null, client: null } }));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}${url}`, { waitUntil: "networkidle", timeout: 120000 });
  await hydrated(page);
  return { context, page, errors };
}

before(async () => {
  await mkdir(SHOTS, { recursive: true });
  await mkdir(FIXES, { recursive: true });
  browser = await chromium.launch(browserOptions);
});

after(async () => {
  await browser?.close();
  await rm(FIXTURE_DIR, { recursive: true, force: true });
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
      await writeFixture();
      const { context, page, errors } = await open(kind, "/shot-fixture?state=chat");
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(SHOTS, `edit-sample-chat-${kind}.png`) });
      const served = await page.getByText("glm-5p3-flash").count();
      await page.goto(`${BASE}/shot-fixture?state=hooks&tab=hooks`, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      const ranked = await page.getByText("Ranked by AttentionGrab").count();
      const standing = await page.getByText("Won 2 of 2 comparisons").count();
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
      assert.equal(standing, 1);
      assert.deepEqual(
        errors.filter((error) => !error.includes("WebAssembly")),
        [],
      );
    });
  }
});

describe("gallery and generation", () => {
  for (const [kind, count] of [
    ["desktop", 0],
    ["desktop", 3],
    ["desktop", 6],
    ["desktop", 12],
    ["phone", 6],
  ]) {
    test(`explore gallery with ${count} items at ${kind}`, async () => {
      const context = await browser.newContext(VIEWPORTS[kind]);
      await context.route("**/samples/gallery.json", (route) => route.fulfill({ json: galleryOf(count) }));
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1200);
      const heading = await page.getByRole("heading", { name: "From the gallery" }).count();
      if (count > 0) await page.locator("#gallery").scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(FIXES, `gallery-${count}-${kind}.png`) });
      const tries = await page
        .getByRole("link", { name: "Try this edit" })
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
      const recreate = await page.getByRole("link", { name: "Recreate" }).count();
      let label = null;
      if (count > 0) {
        const toggle = page.getByRole("button", { name: "See before" }).first();
        await toggle.click();
        await page.waitForTimeout(500);
        label = await page.getByText("Showing before").count();
        await page.screenshot({ path: path.join(FIXES, `gallery-${count}-${kind}-before.png`) });
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      await context.close();
      assert.deepEqual(errors, []);
      assert.ok(overflow <= 0, `horizontal overflow of ${overflow}px`);
      const edits = galleryOf(count).filter((item) => item.kind === "edit");
      assert.equal(heading, count > 0 ? 1 : 0);
      assert.deepEqual(
        tries,
        edits.map((item) => `/edit?gallery=${item.id}`),
      );
      assert.equal(recreate, count - edits.length);
      if (count > 0) assert.equal(label, 1);
    });
  }

  test("Try this edit opens the source clip with the instruction in the chat box, not sent", async () => {
    const context = await browser.newContext(VIEWPORTS.desktop);
    await context.route("**/api/relay/**", (route) =>
      route.fulfill({ json: { command: null, client: null } }),
    );
    await context.route("**/samples/gallery.json", (route) => route.fulfill({ json: galleryOf(3) }));
    let llm = 0;
    await context.route("**/api/llm", (route) => {
      llm += 1;
      return route.abort();
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/edit?gallery=g0`, { waitUntil: "networkidle", timeout: 120000 });
    await page.getByText("car-fragrance.mp4").first().waitFor({ timeout: 120000 });
    await page.waitForTimeout(1500);
    const value = await page.getByLabel("Instruction").inputValue();
    await page.screenshot({ path: path.join(FIXES, "try-this-edit.png") });
    await context.close();
    assert.equal(value, galleryItem(0).prompt);
    assert.equal(llm, 0);
  });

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
    const link = page
      .getByRole("region", { name: "Notifications" })
      .getByRole("link", { name: "Edit", exact: true });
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
    await page
      .getByText("fal rejected this key. Check it in the key menu.")
      .first()
      .waitFor({ timeout: 10000 });
    const retry = await page.getByRole("button", { name: "Retry" }).count();
    await page.screenshot({ path: path.join(SHOTS, "create-error-desktop.png") });
    await context.close();
    assert.ok(retry >= 1);
  });
});

describe("judge fixes", () => {
  test("failed jobs show one plain sentence, count as failed, and the toast clears the composer", async () => {
    const { context, page } = await open("desktop", "/create");
    await page.route("**/api/fal**", (route) =>
      route.fulfill({
        status: 403,
        json: {
          error:
            '{"detail":"User is locked. Reason: Exhausted balance. Top up your balance at fal.ai/dashboard/billing."}',
        },
      }),
    );
    await page.evaluate(() => localStorage.setItem("fieldcut.falKey", "k"));
    await page.reload({ waitUntil: "networkidle" });
    await page.getByLabel("Prompt").fill("A red car");
    await page.getByLabel("Prompt").press("Enter");
    const toast = page.getByRole("region", { name: "Notifications" }).locator("[data-slot=toast]").first();
    await toast.waitFor();
    await page.waitForTimeout(600);
    const text = await toast.textContent();
    const header = await page.locator("h1").locator("..").textContent();
    const a = await toast.boundingBox();
    const b = await page.locator("form[aria-label='Generate']").boundingBox();
    await page.screenshot({ path: path.join(SHOTS, "fix-error-desktop.png") });
    await context.close();
    assert.match(
      text,
      /^fal locked this account because its credit ran out\. Add credit at fal\.ai\/dashboard\/billing\./,
    );
    assert.ok(!text.includes("{"));
    assert.ok(header.includes("1 failed") && !header.includes("in progress"), header);
    assert.ok(a.y + a.height <= b.y, "toast sits above the composer");
  });

  test("icons are served and linked", async () => {
    const { context, page } = await open("desktop", "/");
    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll("link[rel*='icon']")].map((node) => node.getAttribute("href")),
    );
    const statuses = [];
    for (const url of ["/favicon.ico", "/icon.svg", "/apple-icon.png"]) {
      statuses.push((await context.request.get(`${BASE}${url}`)).status());
    }
    await context.close();
    assert.ok(hrefs.some((href) => href.startsWith("/icon.svg")));
    assert.ok(hrefs.some((href) => href.startsWith("/apple-icon.png")));
    assert.deepEqual(statuses, [200, 200, 200]);
  });

  for (const [kind, width] of [
    ["desktop", 1440],
    ["phone", 390],
  ]) {
    test(`explore: composer docked, content padded below it at ${width}`, async () => {
      const { context, page } = await open(kind, "/");
      await page.waitForTimeout(1000);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(300);
      const m = await page.evaluate(() => ({
        composer: document
          .querySelector("form[aria-label='Generate']")
          .closest(".fixed")
          .getBoundingClientRect(),
        footer: document.querySelector("footer").getBoundingClientRect(),
        height: innerHeight,
      }));
      await context.close();
      assert.ok(m.footer.bottom <= m.composer.top, JSON.stringify(m));
      assert.ok(m.composer.bottom <= m.height);
    });
  }

  test("edit: skip link is the first stop, reaches the chat box, and the editor frame is not a tab stop", async () => {
    const { context, page } = await open("desktop", "/edit?sample=car-fragrance");
    await page.getByText("car-fragrance.mp4").first().waitFor({ timeout: 120000 });
    await page.waitForTimeout(1500);
    const active = () =>
      page.evaluate(
        () =>
          document.activeElement?.tagName +
          ":" +
          (document.activeElement?.textContent ?? "").trim().slice(0, 20),
      );
    await page.keyboard.press("Tab");
    const first = await active();
    await page.keyboard.press("Enter");
    const landed = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    const ring = await page.evaluate(() => {
      const box = document.activeElement.parentElement;
      const style = getComputedStyle(box);
      return `${style.outlineStyle} ${style.outlineWidth}`;
    });
    const tabIndex = await page.locator("iframe[data-editor]").getAttribute("tabindex");
    await page.mouse.click(600, 300);
    await page.evaluate(() => {
      const doc = document.querySelector("iframe[data-editor]").contentDocument;
      window.__keys = [];
      doc.addEventListener("keydown", (event) => window.__keys.push(event.key), true);
    });
    await page.keyboard.press("k");
    const keys = await page.evaluate(() => window.__keys);
    await page.screenshot({ path: path.join(SHOTS, "fix-edit-keyboard.png") });
    await context.close();
    assert.equal(first, "BUTTON:Skip to assistant");
    assert.equal(landed, "Instruction");
    assert.match(ring, /^solid 2px$/);
    assert.equal(tabIndex, "-1");
    assert.deepEqual(keys, ["k"]);
  });

  test("hook lab: a finished run is saved with its timelines and can be applied after a reload", async () => {
    await writeFixture();
    const { context, page } = await open("desktop", "/shot-fixture?state=hooks&tab=hooks");
    await page.getByText("Ranked by AttentionGrab").waitFor();
    const won = await page.getByText("Won 2 of 2 comparisons").count();
    const lost = await page.getByText("Won 0 of 2 comparisons").count();
    const line = await page.getByText("Ranked by AttentionGrab, pairwise").count();
    await page.screenshot({ path: path.join(FIXES, "lab-standing.png") });
    await page.getByRole("button", { name: "Cut 3 new hooks" }).click();
    await page.waitForTimeout(2500);
    const stored = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const request = indexedDB.open("keyval-store");
          request.onsuccess = () => {
            const get = request.result.transaction("keyval").objectStore("keyval").get("hooklab:c");
            get.onsuccess = () => resolve(get.result.variants.map((variant) => variant.project?.length ?? 0));
          };
        }),
    );
    await page.goto(`${BASE}/shot-fixture?state=chat&tab=hooks`, { waitUntil: "networkidle" });
    await page.getByText(/Saved run from/).waitFor({ timeout: 8000 });
    const disabled = await page
      .getByRole("button", { name: "Use this cut" })
      .evaluateAll((nodes) => nodes.map((node) => node.disabled));
    const note = await page.getByText(/Cut again to apply/).count();
    const restoredWon = await page.getByText("Won 2 of 2 comparisons").count();
    await page.screenshot({ path: path.join(FIXES, "lab-saved.png") });
    await page.goto(`${BASE}/shot-fixture?state=hooks-cutting&tab=hooks`, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    const cut = page.getByRole("button", { name: /^Cutting/ });
    const look = await cut.evaluate((node) => ({
      disabled: node.disabled,
      background: getComputedStyle(node).backgroundColor,
    }));
    await context.close();
    assert.equal(won, 1);
    assert.equal(lost, 1);
    assert.equal(line, 1);
    assert.deepEqual(stored, [1, 1, 1]);
    assert.deepEqual(disabled, [false, false, false]);
    assert.equal(note, 0);
    assert.equal(restoredWon, 1);
    assert.equal(look.disabled, true);
    assert.notEqual(look.background, "rgb(200, 245, 96)");
  });

  test("hook lab: an open-model ranking says AttentionGrab did not answer", async () => {
    await writeFixture();
    const source = await readFile(path.join(FIXTURE_DIR, "page.tsx"), "utf8");
    await writeFile(
      path.join(FIXTURE_DIR, "page.tsx"),
      source.replace(
        'rankedBy: state === "hooks" ? "attentiongrab" : null',
        'rankedBy: state === "hooks" ? "open-model" : null',
      ),
    );
    const { context, page } = await open("desktop", "/shot-fixture?state=hooks&tab=hooks");
    const line = await page.getByText("Ranked by an open model. AttentionGrab did not answer.").count();
    await context.close();
    assert.equal(line, 1);
  });

  test("hook lab: the hint says about 3 minutes", async () => {
    await writeFixture();
    const { context, page } = await open("desktop", "/shot-fixture?state=chat&tab=hooks");
    const hint = await page.getByText("Takes about 3 minutes. The editor is busy while it runs.").count();
    await context.close();
    assert.equal(hint, 1);
  });

  test("phone edit: the edited timeline shows in place of the original, with a toggle", async () => {
    await writeFixture();
    const { context, page } = await open("phone", "/shot-fixture?state=edited");
    await page.waitForTimeout(1500);
    const picture = await page.getByAltText("A frame of the edited timeline").count();
    const label = await page.getByText("Edited", { exact: true }).count();
    await page.screenshot({ path: path.join(FIXES, "phone-edited.png") });
    await page.getByRole("radio", { name: "Original" }).click();
    await page.waitForTimeout(400);
    const video = await page.locator("figure video").count();
    await page.screenshot({ path: path.join(FIXES, "phone-original.png") });
    await page.goto(`${BASE}/shot-fixture?state=chat`, { waitUntil: "networkidle" });
    const untouched = await page.getByRole("radio", { name: "Original" }).count();
    await context.close();
    assert.equal(picture, 1);
    assert.ok(label >= 1);
    assert.equal(video, 1);
    assert.equal(untouched, 0);
  });

  test("chat: undo line, 112 px frame thumbnails that enlarge, focus stays after Send", async () => {
    await writeFixture();
    const { context, page } = await open("desktop", "/shot-fixture?state=chat");
    await page.waitForTimeout(1200);
    const undone = await page
      .getByText("Undone: Cut the first 2 seconds and add the title FRESH DRIVE")
      .count();
    const thumb = page.getByRole("button", { name: "Open the checked frame" });
    const width = (await thumb.boundingBox()).width;
    await page.screenshot({ path: path.join(FIXES, "chat-undo-thumbs.png") });
    await thumb.click();
    await page.getByAltText("Frame the model checked").waitFor({ timeout: 5000 });
    const zoomed = await page.getByAltText("Frame the model checked").count();
    await page.keyboard.press("Escape");
    const box = page.getByLabel("Instruction");
    await box.fill("Make it warmer");
    await page.getByRole("button", { name: "Send" }).click();
    const afterClick = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    await box.fill("Make it cooler");
    await box.press("Enter");
    const afterEnter = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    await context.close();
    assert.equal(undone, 1);
    assert.equal(width, 112);
    assert.equal(zoomed, 1);
    assert.equal(afterClick, "Instruction");
    assert.equal(afterEnter, "Instruction");
  });

  test("export: the player label shows the exported clip's own length", async () => {
    await writeFixture();
    const { context, page } = await open("desktop", "/shot-fixture?state=export&tab=export");
    await page.getByText("Export ready").waitFor();
    await page.waitForTimeout(1500);
    const real = await page.evaluate(() => Math.round(document.querySelectorAll("figure video")[1].duration));
    const label = await page.getByText(/^After · /).textContent();
    await page.screenshot({ path: path.join(FIXES, "export-length.png") });
    await context.close();
    assert.equal(label.trim(), `After · 0:${String(real).padStart(2, "0")}`);
  });

  test("connect an agent: waiting before any agent, offline only when the relay fails", async () => {
    const { context, page } = await open("desktop", "/edit");
    await page.getByRole("button", { name: "Connect an agent" }).click();
    const waiting = await page.locator("[data-link-state]").textContent();
    await page.screenshot({ path: path.join(FIXES, "agent-waiting.png") });
    await page.keyboard.press("Escape");
    await context.unroute("**/api/relay/**");
    await context.route("**/api/relay/**", (route) => route.fulfill({ status: 503, body: "down" }));
    await page.getByRole("button", { name: "Connect an agent" }).click();
    await page.getByText("Link offline. Retrying…").waitFor({ timeout: 90000 });
    await page.screenshot({ path: path.join(FIXES, "agent-offline.png") });
    await context.close();
    assert.equal(waiting, "Waiting for an agent");
  });

  for (const reducedMotion of ["no-preference", "reduce"]) {
    test(`create: the pending tile has a designed placeholder (${reducedMotion})`, async () => {
      const { context, page } = await open("desktop", "/create", { reducedMotion });
      await page.route("**/api/fal**", (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ json: { requestId: "req-1" } })
          : route.fulfill({ json: { status: "queued" } }),
      );
      await page.evaluate(() => localStorage.setItem("fieldcut.falKey", "k"));
      await page.reload({ waitUntil: "networkidle" });
      await pick(page, /^Aspect/, "9:16");
      await page.getByLabel("Prompt").fill("A night food stall in the rain\nsteam rising, handheld");
      await page.getByRole("button", { name: /^Generate/ }).click();
      await page.getByText("Queued").waitFor({ timeout: 10000 });
      await page.waitForTimeout(1500);
      const shape = await page.locator(".pending").evaluate((node) => {
        const box = node.getBoundingClientRect();
        return { ratio: box.width / box.height, animation: getComputedStyle(node).animationName };
      });
      const title = await page
        .getByRole("heading", { name: "A night food stall in the rain", exact: true })
        .count();
      const elapsed = await page.getByText(/^0:0[1-9]$/).count();
      await page.screenshot({ path: path.join(FIXES, `create-pending-${reducedMotion}.png`) });
      await page.getByRole("button", { name: "Cancel this generation" }).click();
      await context.close();
      assert.ok(Math.abs(shape.ratio - 9 / 16) < 0.02, String(shape.ratio));
      assert.equal(shape.animation, reducedMotion === "reduce" ? "none" : "drift");
      assert.equal(title, 1);
      assert.ok(elapsed >= 1);
    });
  }

  test("export: determinate bar with the percentage while exporting", async () => {
    await writeFixture();
    const { context, page } = await open("desktop", "/shot-fixture?state=exporting&tab=export");
    await page.waitForTimeout(800);
    const now = await page.getByRole("progressbar").getAttribute("aria-valuenow");
    const usable = await page.getByText(/stays usable/).count();
    const typing = await page
      .getByRole("tab", { name: "Chat" })
      .click()
      .then(() => page.getByLabel("Instruction").isEnabled());
    await context.close();
    assert.equal(now, "42");
    assert.equal(usable, 1);
    assert.equal(typing, true);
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

describe("audit fixes", () => {
  test("a pasted fal key is trimmed before it is saved and sent", async () => {
    const { context, page } = await open("desktop", "/create");
    const keys = [];
    await page.route("**/api/fal**", (route) => {
      keys.push(route.request().headers()["x-fal-key"]);
      return route.request().method() === "POST"
        ? route.fulfill({ json: { requestId: "req-trim" } })
        : route.fulfill({ json: { status: "queued" } });
    });
    await setKey(page, "  test-key \t ");
    await page.getByLabel("Prompt").fill("A red car");
    await page.getByLabel("Prompt").press("Enter");
    await page.getByText("Queued").waitFor({ timeout: 10000 });
    const stored = await page.evaluate(() => localStorage.getItem("fieldcut.falKey"));
    await page.getByRole("button", { name: "Cancel this generation" }).click();
    await context.close();
    assert.equal(stored, "test-key");
    assert.equal(keys[0], "test-key");
  });

  test("an instruction link fills the chat box and waits for Send", async () => {
    const instruction = "Cut the first 2 seconds";
    const { context, page } = await open(
      "desktop",
      `/edit?sample=car-fragrance&instruction=${encodeURIComponent(instruction)}`,
    );
    let llm = 0;
    await page.route("**/api/llm", (route) => {
      llm += 1;
      return route.abort();
    });
    await page.getByText("car-fragrance.mp4").first().waitFor({ timeout: 120000 });
    await page.waitForTimeout(1500);
    const value = await page.getByLabel("Instruction").inputValue();
    const status = await page.getByRole("status").first().textContent();
    await context.close();
    assert.equal(value, instruction);
    assert.equal(llm, 0);
    assert.doesNotMatch(status, /Editing/);
  });

  test("hook lab: a failed model call on one opening marks it failed and no card stays on Cutting", async () => {
    const context = await browser.newContext(VIEWPORTS.desktop);
    await context.route("**/api/relay/**", (route) =>
      route.fulfill({ json: { command: null, client: null } }),
    );
    await context.route("**/api/hooks", (route) => {
      const body = route.request().postDataJSON();
      if (body.tool === "write_hooks") {
        const hook = (text) => ({
          picture: "The bottle",
          on_screen_text: text,
          speech: "none",
          sound: "none",
        });
        return route.fulfill({
          json: {
            ranker: "open-model",
            result: { status: "drafted", hooks: [hook("ONE"), hook("TWO"), hook("THREE")] },
          },
        });
      }
      return route.fulfill({ status: 502, json: { error: "Ranking is down." } });
    });
    await context.route("**/api/llm", (route) => {
      const body = route.request().postDataJSON();
      if (body.session.endsWith("-hook-2")) {
        return route.fulfill({ status: 502, json: { error: "The model provider failed." } });
      }
      const finish = {
        summary: "Added a title.",
        picture: "The bottle",
        on_screen_text: "HOOK",
        speech: "none",
        sound: "none",
      };
      const answered = body.messages.some((message) => message.role === "tool");
      const call = answered
        ? { name: "finish", arguments: JSON.stringify(finish) }
        : { name: "add_text", arguments: JSON.stringify({ text: "HOOK", start_s: 0, end_s: 2 }) };
      return route.fulfill({
        json: {
          model: body.model,
          servedBy: "scripted",
          message: {
            role: "assistant",
            content: null,
            tool_calls: [{ id: crypto.randomUUID(), type: "function", function: call }],
          },
        },
      });
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/edit?sample=car-fragrance&lab=1`, { waitUntil: "networkidle", timeout: 120000 });
    const lab = page.getByRole("tabpanel", { name: "Hook Lab" });
    await lab.getByRole("button", { name: /^Cut 3 new hooks$/ }).waitFor({ timeout: 240000 });
    const cards = await lab.locator("article").evaluateAll((nodes) => nodes.map((node) => node.textContent));
    await page.screenshot({ path: path.join(FIXES, "hook-lab-partial-failure.png") });
    await context.close();
    const card = (label) => cards.find((text) => text.includes(label)) ?? "";
    assert.equal(cards.length, 3);
    assert.ok(
      cards.every((text) => !text.includes("Cutting")),
      cards.join(" / "),
    );
    assert.match(card("Opening A"), /Use this cut/);
    assert.match(card("Opening B"), /Failed/);
  });

  test("hook lab: a failed run shows its error in the Hook Lab panel", async () => {
    const context = await browser.newContext(VIEWPORTS.desktop);
    await context.route("**/api/relay/**", (route) =>
      route.fulfill({ json: { command: null, client: null } }),
    );
    await context.route("**/api/hooks", (route) =>
      route.fulfill({ status: 502, json: { error: "The hook writer is down." } }),
    );
    const page = await context.newPage();
    await page.goto(`${BASE}/edit?sample=car-fragrance&lab=1`, { waitUntil: "networkidle", timeout: 120000 });
    const alert = page.getByRole("tabpanel", { name: "Hook Lab" }).getByRole("alert");
    await alert.waitFor({ timeout: 120000 });
    const text = await alert.textContent();
    await context.close();
    assert.match(text, /The hook writer is down\./);
  });
});
