import { newContext } from "../browser.mjs";

export const BASE = process.env.FIELDCUT_URL ?? "http://localhost:3210";
export const E2E = process.env.E2E === "1";
export const FAKE_FAL_PORT = Number(process.env.FAKE_FAL_PORT ?? 8790);

export async function newPage(browser, { falKey } = {}) {
  const context = await newContext(browser, BASE, {
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  if (falKey) {
    await context.addInitScript((key) => {
      localStorage.setItem("fieldcut.falKey", key);
    }, falKey);
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, errors };
}

export async function waitForEditor(page) {
  const box = page.getByPlaceholder(/Tell the editor/);
  await box.waitFor({ timeout: 120_000 });
  await page.waitForFunction(
    () => {
      const el = document.querySelector("textarea[placeholder^='Tell']");
      return el instanceof HTMLTextAreaElement && !el.disabled;
    },
    null,
    { timeout: 120_000 },
  );
  return box;
}

export async function videoSeconds(page, url) {
  return page.evaluate(
    async (src) =>
      await new Promise((resolve, reject) => {
        const video = document.createElement("video");
        video.preload = "metadata";
        video.onloadedmetadata = () => {
          resolve(video.duration);
        };
        video.onerror = () => {
          reject(new Error(`cannot read ${src}`));
        };
        video.src = src;
      }),
    url,
  );
}
