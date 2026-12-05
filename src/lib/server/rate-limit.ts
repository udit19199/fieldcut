const counts = new Map<string, number>();

export function visitorIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function takeDaily(bucket: string, ip: string, limit: number): boolean {
  const day = new Date().toISOString().slice(0, 10);
  for (const key of counts.keys()) if (!key.endsWith(day)) counts.delete(key);
  const key = `${bucket}:${ip}:${day}`;
  const used = counts.get(key) ?? 0;
  if (used >= limit) return false;
  counts.set(key, used + 1);
  return true;
}
