import type { RelayCommand, RelayOutcome, RelayPoll } from "@/lib/mcp-tools";

const SEEN_MS = 30_000;
const IDLE_MS = 3_600_000;
const SWEEP_MS = 60_000;
const MAX_ENTRIES = 10_000;
const MAX_OWNED = 8;

export const SESSION_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

export class RelayLimitError extends Error {}

export class RelayForeignError extends Error {}

interface Entry {
  seenAt: number;
  touchedAt: number;
  owner: string | null;
  client: string | null;
  queue: RelayCommand[];
  waiter: ((command: RelayCommand | null) => void) | null;
  pending: Map<string, (outcome: RelayOutcome) => void>;
}

function memoryStore() {
  const entries = new Map<string, Entry>();
  let sweptAt = 0;

  const sweep = (now: number) => {
    if (now - sweptAt >= SWEEP_MS) {
      sweptAt = now;
      for (const [session, found] of entries) {
        if (now - found.touchedAt > IDLE_MS && found.pending.size === 0 && !found.waiter) {
          entries.delete(session);
        }
      }
    }
    if (entries.size < MAX_ENTRIES) {
      return;
    }
    for (const [session, found] of entries) {
      if (found.pending.size === 0 && !found.waiter) {
        entries.delete(session);
        return;
      }
    }
  };

  const owned = (owner: string): number => {
    let count = 0;
    for (const found of entries.values()) {
      if (found.owner === owner) {
        count += 1;
      }
    }
    return count;
  };

  const evictOwned = (owner: string): boolean => {
    for (const [session, found] of entries) {
      if (found.owner === owner && found.pending.size === 0 && !found.waiter) {
        entries.delete(session);
        return true;
      }
    }
    return false;
  };

  const entry = (session: string, owner: string): Entry => {
    const now = Date.now();
    const known = entries.get(session);
    if (known) {
      if (known.owner !== null && known.owner !== owner) {
        throw new RelayForeignError();
      }
      known.owner ??= owner;
      known.touchedAt = now;
      entries.delete(session);
      entries.set(session, known);
      return known;
    }
    sweep(now);
    if (entries.size >= MAX_ENTRIES) {
      throw new RelayLimitError("The editor relay is full. Try again in a minute.");
    }
    while (owned(owner) >= MAX_OWNED) {
      if (!evictOwned(owner)) {
        throw new RelayLimitError("Too many editor links are open for this account.");
      }
    }
    const found: Entry = {
      seenAt: 0,
      touchedAt: now,
      owner,
      client: null,
      queue: [],
      waiter: null,
      pending: new Map(),
    };
    entries.set(session, found);
    return found;
  };

  return {
    hello(session: string, client: string): void {
      const found = entries.get(session);
      if (found) {
        found.client = client;
        found.touchedAt = Date.now();
      }
    },

    known(session: string): boolean {
      return entries.has(session);
    },

    connected(session: string): boolean {
      const found = entries.get(session);
      if (!found) {
        return false;
      }
      const working = found.pending.size > found.queue.length;
      return Boolean(found.waiter) || working || Date.now() - found.seenAt < SEEN_MS;
    },

    client(session: string): string | null {
      return entries.get(session)?.client ?? null;
    },

    async call(
      session: string,
      command: RelayCommand,
      timeoutMs: number,
      signal: AbortSignal,
    ): Promise<RelayOutcome> {
      const found = entries.get(session);
      if (!found) {
        return { ok: false, error: "The editor tab is not connected." };
      }
      return await new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          finish({
            ok: false,
            error: `The editor tab did not answer within ${Math.round(timeoutMs / 1000)} s. Keep the tab open and in front, then call editor_status.`,
          });
        }, timeoutMs);
        const finish = (outcome: RelayOutcome) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          signal.removeEventListener("abort", stop);
          found.pending.delete(command.id);
          found.queue = found.queue.filter((queued) => queued.id !== command.id);
          resolve(outcome);
        };
        const stop = () => {
          finish({ ok: false, error: "The call was cancelled." });
        };
        found.pending.set(command.id, finish);
        const { waiter } = found;
        if (signal.aborted) {
          stop();
        } else if (waiter) {
          found.waiter = null;
          signal.addEventListener("abort", stop, { once: true });
          waiter(command);
        } else {
          signal.addEventListener("abort", stop, { once: true });
          found.queue.push(command);
        }
      });
    },

    async next(session: string, owner: string, waitMs: number, signal: AbortSignal): Promise<RelayPoll> {
      if (signal.aborted) {
        return { command: null, client: null };
      }
      const found = entry(session, owner);
      found.seenAt = Date.now();
      const queued = found.queue.shift();
      if (queued) {
        return { command: queued, client: found.client };
      }
      found.waiter?.(null);
      return await new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          stop();
        }, waitMs);
        const finish = (command: RelayCommand | null) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          signal.removeEventListener("abort", stop);
          if (found.waiter === finish) {
            found.waiter = null;
          }
          found.seenAt = Date.now();
          resolve({ command, client: found.client });
        };
        const stop = () => {
          finish(null);
        };
        if (signal.aborted) {
          stop();
          return;
        }
        signal.addEventListener("abort", stop, { once: true });
        found.waiter = finish;
      });
    },

    resolve(session: string, id: string, outcome: RelayOutcome, owner: string) {
      const found = entries.get(session);
      if (!found || (found.owner !== null && found.owner !== owner)) {
        return;
      }
      found.seenAt = Date.now();
      const pending = found.pending.get(id);
      if (pending) {
        found.pending.delete(id);
        pending(outcome);
      }
    },
  };
}

declare global {
  var relayStore: ReturnType<typeof memoryStore> | undefined;
}

globalThis.relayStore ??= memoryStore();

export const relay = globalThis.relayStore;
