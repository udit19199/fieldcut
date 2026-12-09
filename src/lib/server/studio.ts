import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { Browser, Page } from "playwright-core";

import type { RelayCommand, RelayOutcome } from "@/lib/mcp-tools";
import type { Opening } from "@/lib/studio";

import { HttpError } from "./http";

const MAX_OPEN = 2;
const IDLE_MS = 3_600_000;
const START_MS = 100_000;
const GONE = "This project is no longer open. Make a new one with create_video.";

export interface Bridge {
  prepare(): Promise<Opening>;
  save(video: Buffer): Promise<string>;
  api(path: string, body: string): Promise<{ status: number; body: string }>;
}

interface Studio {
  has(token: string): boolean;
  create(token: string, bridge: Bridge): Promise<string>;
  call(token: string, command: RelayCommand, timeoutMs: number): Promise<RelayOutcome>;
  close(token: string): Promise<void>;
}

const studioUrl = () => process.env.STUDIO_URL ?? `http://127.0.0.1:${process.env.PORT ?? "3210"}/headless`;

const exportPath = (id: string) =>
  join(process.env.DATA_DIR?.trim() || join(process.cwd(), "data"), "studio", `${id}.mp4`);

export async function saveExport(video: Buffer): Promise<string> {
  const id = randomBytes(32).toString("base64url");
  const path = exportPath(id);
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, video);
  return id;
}

export const readExport = async (id: string): Promise<Buffer> => await readFile(exportPath(id));

type Entry = { page: Page | null; touchedAt: number };

function studioPages(): Studio {
  const pages = new Map<string, Entry>();
  let browser: Promise<Browser> | null = null;

  const launch = () => {
    browser ??= import("playwright-core")
      .then(
        async ({ chromium }) =>
          await chromium.launch({
            executablePath: process.env.BROWSER_PATH ?? "/usr/bin/google-chrome",
            headless: true,
            args: ["--enable-unsafe-webgpu"],
          }),
      )
      .then(
        (launched) => {
          launched.on("disconnected", () => {
            browser = null;
            pages.clear();
          });
          return launched;
        },
        (error: Error) => {
          browser = null;
          throw error;
        },
      );
    return browser;
  };

  const close = async (token: string) => {
    const found = pages.get(token);
    pages.delete(token);
    await found?.page?.close();
  };

  const idle = async (page: Page) =>
    await page.evaluate(() => window.fieldcutStudio.idle()).catch(() => true);

  const open = async (entry: Entry, bridge: Bridge): Promise<string> => {
    const page = await (await launch()).newPage({ viewport: { width: 1280, height: 720 } });
    entry.page = page;
    await page.exposeFunction("fieldcutPrepare", bridge.prepare);
    await page.exposeFunction(
      "fieldcutSave",
      async (base64: string) => await bridge.save(Buffer.from(base64, "base64")),
    );
    await page.route(/\/api\/(llm|hooks)$/, async (route) => {
      const reply = await bridge.api(
        new URL(route.request().url()).pathname,
        route.request().postData() ?? "",
      );
      await route.fulfill({ status: reply.status, contentType: "application/json", body: reply.body });
    });
    await page.goto(studioUrl());
    await page.waitForFunction(() => "fieldcutStudio" in window, null, { timeout: START_MS });
    return await page.evaluate(() => window.fieldcutStudio.create());
  };

  const evict = async () => {
    const now = Date.now();
    const byAge = [...pages].sort(([, a], [, b]) => a.touchedAt - b.touchedAt);
    for (const [token, { page, touchedAt }] of byAge) {
      if (page && (now - touchedAt > IDLE_MS || pages.size >= MAX_OPEN) && (await idle(page))) {
        await close(token);
      }
    }
  };

  return {
    has: (token) => pages.has(token),
    close,

    async create(token, bridge) {
      await evict();
      if (pages.has(token)) {
        throw new HttpError(409, "This project is already opening. Call jobs_wait on it, then retry.");
      }
      if (pages.size >= MAX_OPEN) {
        throw new HttpError(
          503,
          `Fieldcut is already making or exporting ${MAX_OPEN} videos. Try again in a few minutes.`,
        );
      }
      const entry: Entry = { page: null, touchedAt: Date.now() };
      pages.set(token, entry);
      return await open(entry, bridge).catch(async () => {
        await close(token);
        throw new HttpError(503, "The editor did not start in time. Try again in a minute.");
      });
    },

    async call(token, command, timeoutMs) {
      const found = pages.get(token);
      if (!found?.page) {
        return { ok: false, error: GONE };
      }
      found.touchedAt = Date.now();
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<RelayOutcome>((resolve) => {
        timer = setTimeout(() => {
          resolve({
            ok: false,
            error: `The project did not answer within ${Math.round(timeoutMs / 1000)} s.`,
          });
        }, timeoutMs);
      });
      const answer = found.page
        .evaluate(async (json) => await window.fieldcutStudio.run(JSON.parse(json)), JSON.stringify(command))
        .catch((): RelayOutcome => ({ ok: false, error: GONE }));
      return await Promise.race([answer, timeout]).finally(() => {
        clearTimeout(timer);
      });
    },
  };
}

declare global {
  var studioStore: Studio | undefined;
}

globalThis.studioStore ??= studioPages();

export const studio = globalThis.studioStore;
