import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";

import { filmcraftAssets, PACKED, packFilmcraft } from "./src/lib/server/filmcraft-assets";

const dev = process.env.NODE_ENV === "development";
const falUpstream = process.env.FAL_BASE_URL ? ` ${new URL(process.env.FAL_BASE_URL).origin}` : "";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob: data:",
  "font-src 'self'",
  "worker-src 'self' blob:",
  `connect-src 'self' blob: data: https://fal.media https://*.fal.media https://v3.fal.media https://storage.googleapis.com/falserverless/${falUpstream}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const acceptsBrotli = [{ type: "header" as const, key: "accept-encoding", value: ".*\\bbr\\b.*" }];

export default async function config(phase: string): Promise<NextConfig> {
  if (phase === PHASE_PRODUCTION_BUILD) {
    await packFilmcraft();
  }
  const packed = phase === PHASE_PRODUCTION_BUILD || phase === PHASE_PRODUCTION_SERVER ? PACKED : [];
  return {
    poweredByHeader: false,
    experimental: { proxyClientMaxBodySize: "5mb" },
    env: { FILMCRAFT_ASSETS: JSON.stringify(await filmcraftAssets()) },
    async rewrites() {
      return {
        beforeFiles: packed.map(({ file }) => ({
          source: `/filmcraft/${file}`,
          has: acceptsBrotli,
          destination: `/filmcraft-br/${file}.br`,
        })),
        afterFiles: [],
        fallback: [],
      };
    },
    async headers() {
      return [
        {
          source: "/:path*",
          headers: [
            { key: "Content-Security-Policy", value: csp },
            { key: "Referrer-Policy", value: "same-origin" },
            { key: "Strict-Transport-Security", value: "max-age=63072000" },
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
            { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          ],
        },
        {
          source: "/mcp/:path*",
          headers: [{ key: "Cache-Control", value: "no-store" }],
        },
        {
          source: "/filmcraft/:file(.*\\.(?:wasm|js))",
          headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
        },
        { source: "/filmcraft/index.html", headers: [{ key: "Cache-Control", value: "no-cache" }] },
        ...packed.map(({ file, type }) => ({
          source: `/filmcraft/${file}`,
          has: acceptsBrotli,
          headers: [
            { key: "Content-Encoding", value: "br" },
            { key: "Content-Type", value: type },
            { key: "Vary", value: "Accept-Encoding" },
          ],
        })),
      ];
    },
  };
}
