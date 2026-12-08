import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { Browser, Page } from "playwright-core";

import type { RelayCommand, RelayOutcome } from "@/lib/mcp-tools";
import type { StoryMedia } from "@/lib/studio";

const MAX_OPEN = 2;
const IDLE_MS = 3_600_000;
const START_MS = 180_000;

interface Bridge {
  prepare(): Promise<StoryMedia>;
  save(video: Buffer): Promise<string>;
}

interface Studio {
  has(token: string | null): token is string;
  create(token: string, bridge: Bridge): Promise<string>;
  call(token: string, command: RelayCommand, timeoutMs: number): Promise<RelayOutcome>;
}

const studioUrl = () => process.env.STUDIO_URL ?? `http://127.0.0.1:${process.env.PORT ?? "3210"}/headless`;

const exportPath = (token: string) =>
  join(process.env.DATA_DIR?.trim() || join(process.cwd(), "data"), "studio", `${token}.mp4`);

export async function saveExport(token: string, video: Buffer): Promise<void> {
  const path = exportPath(token);
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, video);
}

export const readExport = async (token: string): Promise<Buffer> => await readFile(exportPath(token));

function studioPages(): Studio {
  const pages = new Map<string, { page: Page; touchedAt: number }>();
  let browser: Promise<Browser> | null = null;

  const launch = () => {
    browser ??= import("playwright-core").then(
      async ({ chromium }) =>
        await chromium.launch({
          executablePath: process.env.BROWSER_PATH ?? "/usr/bin/google-chrome",
          headless: true,
          args: ["--enable-unsafe-webgpu"],
        }),
    );
    return browser;
  };

  const close = async (token: string) => {
    const found = pages.get(token);
    pages.delete(token);
    await found?.page.close();
  };

  const evict = async () => {
    const now = Date.now();
    const byAge = [...pages].sort(([, a], [, b]) => a.touchedAt - b.touchedAt);
    for (const [token, { touchedAt }] of byAge) {
      if (now - touchedAt > IDLE_MS || pages.size >= MAX_OPEN) {
        await close(token);
      }
    }
  };

  return {
    has: (token: string | null): token is string => token !== null && pages.has(token),

    async create(token: string, bridge: Bridge): Promise<string> {
      await evict();
      const page = await (await launch()).newPage({ viewport: { width: 1280, height: 720 } });
      pages.set(token, { page, touchedAt: Date.now() });
      await page.exposeFunction("fieldcutPrepare", bridge.prepare);
      await page.exposeFunction(
        "fieldcutSave",
        async (base64: string) => await bridge.save(Buffer.from(base64, "base64")),
      );
      await page.goto(studioUrl());
      await page.waitForFunction(() => "fieldcutStudio" in window, null, { timeout: START_MS });
      return await page.evaluate(() => window.fieldcutStudio.create());
    },

    async call(token: string, command: RelayCommand, timeoutMs: number): Promise<RelayOutcome> {
      const found = pages.get(token);
      if (!found) {
        return { ok: false, error: "This project is no longer open." };
      }
      found.touchedAt = Date.now();
      const timeout = new Promise<RelayOutcome>((resolve) => {
        setTimeout(() => {
          resolve({
            ok: false,
            error: `The project did not answer within ${Math.round(timeoutMs / 1000)} s.`,
          });
        }, timeoutMs);
      });
      return await Promise.race([
        found.page.evaluate(
          async (json) => await window.fieldcutStudio.run(JSON.parse(json)),
          JSON.stringify(command),
        ),
        timeout,
      ]);
    },
  };
}

declare global {
  var studioStore: Studio | undefined;
}

globalThis.studioStore ??= studioPages();

export const studio = globalThis.studioStore;
