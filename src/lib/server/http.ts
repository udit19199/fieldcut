export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const fail = (status: number, message: string, headers?: Record<string, string>): Response =>
  Response.json({ error: message }, { status, headers: { "cache-control": "no-store", ...headers } });

const publicHost = (req: Request): string =>
  req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;

const configuredOrigin = (): string | null => {
  if (process.env.NODE_ENV !== "production") {
    return null;
  }
  const value = process.env.BETTER_AUTH_URL;
  if (!value) {
    return null;
  }
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

export const publicOrigin = (req: Request): string => {
  const configured = configuredOrigin();
  if (configured) {
    return configured;
  }
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  return `${proto}://${publicHost(req)}`;
};

export const foreignOrigin = (req: Request): boolean => {
  const from = req.headers.get("origin");
  if (from === null) {
    return false;
  }
  return URL.parse(from)?.origin !== publicOrigin(req);
};

export const assertSameOrigin = (req: Request): void => {
  if (foreignOrigin(req)) {
    throw new HttpError(403, "Origin not allowed.");
  }
};

export const assertOwnSite = (req: Request): void => {
  const from = req.headers.get("origin");
  if (from === null ? req.headers.get("sec-fetch-site") !== "same-origin" : foreignOrigin(req)) {
    throw new HttpError(403, "Origin not allowed.");
  }
};

export const handle =
  <T>(run: (req: Request) => Promise<T>) =>
  async (req: Request): Promise<Response> => {
    try {
      return Response.json(await run(req), { headers: { "cache-control": "no-store" } });
    } catch (error) {
      if (error instanceof HttpError) {
        return fail(error.status, error.message, error.headers);
      }
      if (error instanceof UpstreamError) {
        return fail(502, "The upstream service failed.");
      }
      return fail(502, "The request failed.");
    }
  };

export function parseJson<T>(text: string): T | undefined {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const declaredTooLarge = (req: Request, maxBytes: number): boolean => {
  const declared = Number(req.headers.get("content-length"));
  return Number.isFinite(declared) && declared > maxBytes;
};

export async function readText(req: Request, maxBytes: number): Promise<string> {
  if (declaredTooLarge(req, maxBytes)) {
    throw new HttpError(413, "Request too large.");
  }
  if (!req.body) {
    return "";
  }
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new HttpError(413, "Request too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function readJson<T>(req: Request, maxBytes: number): Promise<T> {
  const type = req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") {
    throw new HttpError(415, "Send the request as application/json.");
  }
  const body = parseJson<T>(await readText(req, maxBytes));
  if (body === undefined) {
    throw new HttpError(400, "The request body is not JSON.");
  }
  return body;
}

export async function fetchJson<T>(url: string, init: RequestInit, timeoutMs = 30_000): Promise<T> {
  const signal = init.signal ?? AbortSignal.timeout(timeoutMs);
  const res = await fetch(url, { ...init, signal }).catch(() => {
    throw new UpstreamError(502, "The upstream request failed.");
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 500);
    throw new UpstreamError(res.status, detail || "The upstream service failed.");
  }
  return await res.json().catch(() => {
    throw new UpstreamError(502, "The upstream reply was not JSON.");
  });
}
