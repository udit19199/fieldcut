import type { NextConfig } from "next";
import { filmcraftAssets } from "./src/app/filmcraft-assets";

export default async function config(): Promise<NextConfig> {
  return {
    env: { FILMCRAFT_ASSETS: JSON.stringify(await filmcraftAssets()) },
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
}
