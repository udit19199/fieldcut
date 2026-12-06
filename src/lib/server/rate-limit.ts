const counts = new Map<string, number>();
let countedDay = "";

export function visitorIp(req: Request): string {
  const header =
    req.headers.get("x-vercel-forwarded-for") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for");
  return header?.split(",")[0]?.trim() ?? "unknown";
}

export function takeDaily(bucket: string, id: string, limit: number): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== countedDay) {
    countedDay = today;
    counts.clear();
  }
  const key = `${bucket}:${id}`;
  const used = counts.get(key) ?? 0;
  counts.set(key, used + 1);
  return used < limit;
}
