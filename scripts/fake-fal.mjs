import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

const POLLS_QUEUED = 2;
const POLLS_RUNNING = 4;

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
  let submitted = 0;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://fake").pathname;
    const json = (body) =>
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (url.startsWith("/media/")) {
      const file = clips[Number(url.split("/")[2]) % clips.length];
      res.writeHead(200, {
        "content-type": "video/mp4",
        "access-control-allow-origin": "*",
        "content-length": fs.statSync(file).size,
      });
      return fs.createReadStream(file).pipe(res);
    }
    if (req.method === "POST") {
      return json({ request_id: `00000000-0000-4000-8000-${String(submitted++).padStart(12, "0")}` });
    }
    const id = url.split("/requests/")[1]?.split("/")[0] ?? "";
    if (url.endsWith("/status")) {
      const count = (polls.get(id) ?? 0) + 1;
      polls.set(id, count);
      return json({
        status: count <= POLLS_QUEUED ? "IN_QUEUE" : count <= POLLS_RUNNING ? "IN_PROGRESS" : "COMPLETED",
      });
    }
    json({ video: { url: `http://127.0.0.1:${port}/media/${Number(id.split("-")[4])}` } });
  });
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
