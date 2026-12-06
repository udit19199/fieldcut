export const browserOptions = {
  executablePath: process.env.BROWSER_PATH ?? "/Applications/Helium.app/Contents/MacOS/Helium",
  headless: true,
  args: ["--enable-unsafe-webgpu"],
};
