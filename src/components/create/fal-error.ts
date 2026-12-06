type Detail = { detail?: string | { msg?: string }[] };

function detailText(raw: string): string {
  const start = raw.indexOf("{");
  if (start < 0) return raw.trim();
  try {
    const { detail } = JSON.parse(raw.slice(start)) as Detail;
    if (typeof detail === "string") return detail.trim();
    if (Array.isArray(detail)) {
      const messages = detail.flatMap((entry) => (entry.msg ? [entry.msg] : []));
      if (messages.length > 0) return messages.join(" ");
    }
  } catch {
    return raw.trim();
  }
  return raw.trim();
}

export function plainError(raw: string): string {
  const text = detailText(raw);
  if (/balance|credit|billing|locked/i.test(text)) {
    return "This fal account has no credit. Add credit at fal.ai/dashboard/billing.";
  }
  if (/authenticat|unauthori|forbidden|invalid.*(key|credential)|cannot access application/i.test(text)) {
    return "fal rejected this key. Check it in the key menu.";
  }
  if (/fetch failed|failed to fetch|network|ECONN|ETIMEDOUT/i.test(text)) {
    return "Could not reach fal.ai. Try again in a moment.";
  }
  return text || "The model could not make this.";
}
