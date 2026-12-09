import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

const POLLS_QUEUED = 2;
const POLLS_RUNNING = 4;
const FIXTURES = path.resolve(import.meta.dirname, "..", "tests", "fixtures");
const MEDIA = {
  still: { file: path.join(FIXTURES, "still.png"), type: "image/png" },
  voice: { file: path.join(FIXTURES, "voice.wav"), type: "audio/wav" },
  vector: { file: path.join(FIXTURES, "still.png"), type: "image/svg+xml" },
};

export async function startFakeFal({ port = 8790, clipDir = "tests/fixtures" } = {}) {
  const clips = fs
    .readdirSync(clipDir)
    .filter((name) => name.endsWith(".mp4"))
    .sort()
    .map((name) => path.resolve(clipDir, name));
  if (clips.length === 0) {
    throw new Error(`No .mp4 files in ${clipDir}`);
  }
  const polls = new Map();
  const endpoints = [];
  const failing = new Set();
  const output = (endpoint, n) => {
    const media = `http://127.0.0.1:${port}/media`;
    if (endpoint.includes("flux")) {
      return { images: [{ url: `${media}/still`, width: 720, height: 1280, content_type: "image/png" }] };
    }
    if (endpoint.includes("kokoro")) {
      return { audio: { url: `${media}/voice` } };
    }
    return { video: { url: `${media}/${n}` } };
  };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://fake").pathname;
    const json = (body) =>
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (url.startsWith("/media/")) {
      const name = url.split("/")[2];
      const { file, type } = MEDIA[name] ?? { file: clips[Number(name) % clips.length], type: "video/mp4" };
      res.writeHead(200, {
        "content-type": type,
        "access-control-allow-origin": "*",
        "content-length": fs.statSync(file).size,
      });
      return fs.createReadStream(file).pipe(res);
    }
    if (req.method === "POST") {
      const id = `00000000-0000-4000-8000-${String(endpoints.length).padStart(12, "0")}`;
      endpoints.push(url.slice(1));
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        if (Buffer.concat(chunks).includes("fake-fail")) {
          failing.add(id);
        }
        json({ request_id: id });
      });
      return;
    }
    const id = url.split("/requests/")[1]?.split("/")[0] ?? "";
    if (url.endsWith("/status")) {
      const count = (polls.get(id) ?? 0) + 1;
      polls.set(id, count);
      const status =
        count <= POLLS_QUEUED ? "IN_QUEUE" : count <= POLLS_RUNNING ? "IN_PROGRESS" : "COMPLETED";
      return json(failing.has(id) && status === "COMPLETED" ? { status, error: "fake failure" } : { status });
    }
    const n = Number(id.split("-")[4]);
    json(output(endpoints[n] ?? "", n));
  });
  server.endpoints = endpoints;
  return await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      resolve(server);
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [port = "8790", clipDir = "tests/fixtures"] = process.argv.slice(2);
  await startFakeFal({ port: Number(port), clipDir });
  console.log(`fake fal on http://127.0.0.1:${port}, serving .mp4 files from ${clipDir}`);
}
