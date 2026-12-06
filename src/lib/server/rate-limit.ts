const MAX_KEYS = 50_000;
const counts = new Map<string, number>();
const totals = new Map<string, number>();
let countedDay = "";

function clientIp(req: Request): string {
  const header =
    req.headers.get("x-vercel-forwarded-for") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for");
  return header?.split(",")[0]?.trim() ?? "unknown";
}

function ipv6Prefix(ip: string): string {
  const [head = "", tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = ip.includes("::") ? Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0") : [];
  const groups = [...left, ...gap, ...right].slice(0, 4);
  return `${groups.map((group) => Number.parseInt(group, 16).toString(16)).join(":")}::/64`;
}

export function visitorIp(req: Request): string {
  const ip = clientIp(req).replace(/%.*$/, "");
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1);
  return ipv6Prefix(ip);
}

function today(): void {
  const day = new Date().toISOString().slice(0, 10);
  if (day === countedDay) return;
  countedDay = day;
  counts.clear();
  totals.clear();
}

function take(map: Map<string, number>, key: string, limit: number): boolean {
  const used = map.get(key) ?? 0;
  if (used === 0 && map.size >= MAX_KEYS) map.delete(String(map.keys().next().value));
  map.set(key, used + 1);
  return used < limit;
}

export function takeDaily(bucket: string, id: string, limit: number): boolean {
  today();
  return take(counts, `${bucket}:${id}`, limit);
}

export function takeSiteDaily(bucket: string, limit: number): boolean {
  today();
  return take(totals, bucket, limit);
}
