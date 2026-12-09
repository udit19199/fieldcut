import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { bundle, root } from "./bundle.mjs";

const LIMITS = { maxBytes: 1000, types: /^(image|video|audio)\//, timeoutMs: 5000 };
let server;
let base;
let safeFetch;

before(async () => {
  server = createServer((req, res) => {
    const routes = {
      "/ok.png": () => res.writeHead(200, { "content-type": "image/png" }).end(Buffer.alloc(10, 1)),
      "/redirect": () => res.writeHead(302, { location: "http://169.254.169.254/latest/meta-data" }).end(),
      "/big": () => res.writeHead(200, { "content-type": "video/mp4" }).end(Buffer.alloc(5000)),
      "/page": () => res.writeHead(200, { "content-type": "text/html" }).end("<html></html>"),
    };
    (routes[req.url] ?? (() => res.writeHead(404).end()))();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  process.env.FAL_BASE_URL = base;
  ({ safeFetch } = await bundle("net", `${root}src/lib/server/net.ts`));
});

after(() => server.close());

test("net T3: private, loopback, metadata and non-https targets are refused before any request", async () => {
  const refused = [
    "https://127.0.0.1/a.png",
    "https://localhost/a.png",
    "https://10.0.0.1/a.png",
    "https://192.168.1.1/a.png",
    "https://172.16.0.1/a.png",
    "https://169.254.169.254/latest/meta-data",
    "https://100.64.0.1/a.png",
    "https://0.0.0.0/a.png",
    "https://[::1]/a.png",
    "https://[fc00::1]/a.png",
    "https://[fe80::1]/a.png",
    "https://[::ffff:127.0.0.1]/a.png",
    "http://example.com/a.png",
    "file:///etc/passwd",
    "https://user:pass@example.com/a.png",
    "not a url",
  ];
  for (const url of refused) {
    await assert.rejects(safeFetch(url, LIMITS), (error) => {
      assert.equal(error.status, 400, url);
      assert.match(error.message, /https|fetch|user name/, url);
      return true;
    });
  }
});

test("net T3: only the default https port is fetched", async () => {
  for (const url of ["https://example.com:8443/a.png", "https://1.1.1.1:22/a.png"]) {
    await assert.rejects(safeFetch(url, LIMITS), /standard port/);
  }
});

test("net T3: redirects are not followed, and size and type limits hold", async () => {
  const fetched = await safeFetch(`${base}/ok.png`, LIMITS);
  assert.equal(fetched.type, "image/png");
  assert.equal(fetched.bytes.length, 10);
  await assert.rejects(safeFetch(`${base}/redirect`, LIMITS), /redirects/);
  await assert.rejects(safeFetch(`${base}/big`, LIMITS), /larger than/);
  await assert.rejects(safeFetch(`${base}/page`, LIMITS), /not a supported media file/);
  await assert.rejects(safeFetch(`${base}/missing.png`, LIMITS), /HTTP 404/);
});
