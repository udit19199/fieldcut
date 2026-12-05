export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function fail(status: number, message: string): Response {
  return Response.json({ error: message }, { status });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) return fail(error.status, error.message);
  return fail(502, error instanceof Error ? error.message : "Upstream request failed");
}

export async function postJson<T>(url: string, headers: Record<string, string>, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  }).catch((error: unknown) => {
    throw new HttpError(502, error instanceof Error ? error.message : "Upstream request failed");
  });
  if (!res.ok) throw new HttpError(res.status, (await res.text()).slice(0, 500));
  return (await res.json()) as T;
}
