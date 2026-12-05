import type { NextConfig } from "next";

const config: NextConfig = {
  async headers() {
    return [
      {
        source: "/filmcraft/:file(.*\\.(?:wasm|js))",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      { source: "/filmcraft/index.html", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default config;
