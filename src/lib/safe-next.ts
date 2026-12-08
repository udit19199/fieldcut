export function safeNext(next: string | null | undefined): string {
  const safe =
    next?.startsWith("/") === true &&
    !next.startsWith("//") &&
    !next.includes("\\") &&
    ![...next].some((char) => char.charCodeAt(0) < 32);
  return safe ? (next as string) : "/";
}
