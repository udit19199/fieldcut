interface Detail {
  detail?: string | { msg?: string }[];
}

function detailText(raw: string): string {
  const start = raw.indexOf("{");
  if (start === -1) {
    return raw.trim();
  }
  try {
    const { detail }: Detail = JSON.parse(raw.slice(start));
    if (typeof detail === "string") {
      return detail.trim();
    }
    if (Array.isArray(detail)) {
      const messages = detail.flatMap((entry) => (entry.msg ? [entry.msg] : []));
      if (messages.length > 0) {
        return messages.join(" ");
      }
    }
  } catch {
    return raw.trim();
  }
  return raw.trim();
}

export function plainError(raw: string): string {
  const text = detailText(raw);
  if (/admin lock/i.test(text)) {
    return "Your fal account is locked. Contact fal support to unlock it.";
  }
  if (/locked/i.test(text) && /balance|credit/i.test(text)) {
    return "Your fal account ran out of credit. Add credit on fal.ai and try again.";
  }
  if (/balance|credit|billing/i.test(text)) {
    return "Your fal account has no credit. Add credit on fal.ai and try again.";
  }
  if (/locked/i.test(text)) {
    const reason = /reason:\s*([^.]+)/i.exec(text)?.[1];
    return `Your fal account is locked${reason ? ` (${reason.trim()})` : ""}. Check your account on fal.ai.`;
  }
  if (/authenticat|unauthori|forbidden|invalid.*(key|credential)|cannot access application/i.test(text)) {
    return "fal rejected this key. Check it in the key menu.";
  }
  if (/fetch failed|failed to fetch|network|ECONN|ETIMEDOUT/i.test(text)) {
    return "Could not reach fal.ai. Try again in a moment.";
  }
  return text || "The model could not make this.";
}
