import { fetchClientMetadataResource } from "@better-auth/cimd/node";

import { HttpError } from "./http";

export type Fetched = { bytes: Buffer; type: string };

const trustedOrigin = (): string | null => {
  const base = process.env.FAL_BASE_URL;
  return base ? new URL(base).origin : null;
};

const refuse = (message: string): never => {
  throw new HttpError(400, message);
};

export async function safeFetch(
  url: string,
  { maxBytes, types, timeoutMs }: { maxBytes: number; types: RegExp; timeoutMs: number },
  signal: AbortSignal = new AbortController().signal,
): Promise<Fetched> {
  const target = URL.parse(url);
  const trusted = target !== null && target.origin === trustedOrigin();
  if (!target || (target.protocol !== "https:" && !trusted) || target.username || target.password) {
    return refuse("Use a public https:// URL without a user name or password in it.");
  }
  const limit = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  const res = await Promise.resolve(
    trusted
      ? fetch(target, { redirect: "manual", signal: limit })
      : fetchClientMetadataResource(target, { signal: limit }),
  ).catch(() => refuse("Fieldcut could not fetch that URL. Use a public https:// address it can reach."));
  if (res.status >= 300 && res.status < 400) {
    return refuse("That URL redirects. Give Fieldcut the final URL.");
  }
  if (!res.ok || !res.body) {
    return refuse(`That URL answered with HTTP ${res.status}.`);
  }
  const type = (res.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
  if (!types.test(type)) {
    return refuse(`That URL is ${type || "an unknown type"}, not a supported media file.`);
  }
  if (Number(res.headers.get("content-length")) > maxBytes) {
    return refuse(`That file is larger than ${Math.round(maxBytes / 1_000_000)} MB.`);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.byteLength;
    if (size > maxBytes) {
      return refuse(`That file is larger than ${Math.round(maxBytes / 1_000_000)} MB.`);
    }
    chunks.push(Buffer.from(chunk));
  }
  return { bytes: Buffer.concat(chunks), type };
}
