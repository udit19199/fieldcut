const tails = new Map<string, Promise<unknown>>();

export function serial<T>(key: string, run: () => Promise<T>): Promise<T> {
  const next = (tails.get(key) ?? Promise.resolve()).then(run);
  const tail = next.catch(() => null);
  tails.set(key, tail);
  tail.then(() => {
    if (tails.get(key) === tail) {
      tails.delete(key);
    }
  });
  return next;
}
