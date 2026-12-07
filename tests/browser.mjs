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

const CREDENTIALS = { email: "fieldcut-tests@example.com", password: "fieldcut-tests-password" };
const cookies = new Map();

export async function sessionCookie(base) {
  const cached = cookies.get(base);
  if (cached) {
    return cached;
  }
  const call = async (path, body) =>
    await fetch(`${base}/api/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: new URL(base).origin },
      body: JSON.stringify(body),
    });
  let res = await call("sign-in/email", CREDENTIALS);
  if (!res.ok) {
    res = await call("sign-up/email", { ...CREDENTIALS, name: "Fieldcut Tests" });
  }
  const header = res.headers.getSetCookie().find((value) => value.includes("session_token="));
  if (!header) {
    throw new Error(`could not sign in: ${res.status} ${await res.text()}`);
  }
  const cookie = header.split(";")[0];
  cookies.set(base, cookie);
  return cookie;
}

export async function newContext(browser, base, options) {
  const context = await browser.newContext(options);
  const [name, value] = (await sessionCookie(base)).split("=");
  await context.addCookies([{ name, value, url: base }]);
  return context;
}
