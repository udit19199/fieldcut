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

export const handle =
  (run: (req: Request) => Promise<unknown>) =>
  (req: Request): Promise<Response> =>
    run(req).then(
      (body) => Response.json(body),
      (error: Error) => fail(error instanceof HttpError ? error.status : 502, error.message),
    );

export async function readJson<T>(req: Request, maxBytes: number): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Request too large.");
  return JSON.parse(text) as T;
}

export async function fetchJson<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init).catch((error: Error) => {
    throw new HttpError(502, error.message);
  });
  if (!res.ok) throw new HttpError(res.status, (await res.text()).slice(0, 500));
  return (await res.json()) as T;
}

export function parseJson<T>(text: string): T | undefined {
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}
