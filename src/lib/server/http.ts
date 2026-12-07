export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const fail = (status: number, message: string): Response =>
  Response.json({ error: message }, { status });

const publicHost = (req: Request): string =>
  req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;

export const publicOrigin = (req: Request): string => {
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  return `${proto}://${publicHost(req)}`;
};

export const foreignOrigin = (req: Request): boolean => {
  const from = req.headers.get("origin");
  return from !== null && URL.parse(from)?.host !== publicHost(req);
};

export const handle =
  <T>(run: (req: Request) => Promise<T>) =>
  async (req: Request): Promise<Response> =>
    await run(req).then(
      (body) => Response.json(body),
      (error: Error) => {
        if (error instanceof HttpError) {
          return fail(error.status, error.message);
        }
        return fail(502, "The request failed.");
      },
    );

export function parseJson<T>(text: string): T | undefined {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const declaredTooLarge = (req: Request, maxBytes: number): boolean =>
  Number(req.headers.get("content-length")) > maxBytes;

export async function readJson<T>(req: Request, maxBytes: number): Promise<T> {
  if (declaredTooLarge(req, maxBytes)) {
    throw new HttpError(413, "Request too large.");
  }
  const text = await req.text();
  if (text.length > maxBytes) {
    throw new HttpError(413, "Request too large.");
  }
  const body = parseJson<T>(text);
  if (body === undefined) {
    throw new HttpError(400, "The request body is not JSON.");
  }
  return body;
}

export async function fetchJson<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init).catch((error: Error) => {
    throw new HttpError(502, error.message);
  });
  if (!res.ok) {
    throw new HttpError(res.status, (await res.text()).slice(0, 500));
  }
  return await res.json().catch((error: Error) => {
    throw new HttpError(502, error.message);
  });
}
