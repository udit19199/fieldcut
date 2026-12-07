import { existsSync } from "node:fs";

const executablePath = [
  process.env.BROWSER_PATH,
  "/Applications/Helium.app/Contents/MacOS/Helium",
  "/usr/bin/google-chrome",
].find((path) => path !== undefined && existsSync(path));

export const browserOptions = {
  executablePath,
  headless: true,
  args: ["--enable-unsafe-webgpu"],
};
