const urls = new WeakMap<Blob, string>();

export function objectUrl(blob: Blob): string {
  const url = urls.get(blob) ?? URL.createObjectURL(blob);
  urls.set(blob, url);
  return url;
}
