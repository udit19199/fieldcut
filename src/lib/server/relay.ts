import type { RelayCommand, RelayOutcome, RelayPoll } from "@/lib/mcp-tools";

const SEEN_MS = 30_000;
const IDLE_MS = 3_600_000;
const SWEEP_MS = 60_000;
const MAX_ENTRIES = 10_000;

export const SESSION_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

interface Entry {
  seenAt: number;
  touchedAt: number;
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

  const entry = (session: string): Entry => {
    const now = Date.now();
    const known = entries.get(session);
    if (known) {
      entries.delete(session);
    } else {
      sweep(now);
    }
    const found = known ?? {
      seenAt: 0,
      touchedAt: now,
      client: null,
      queue: [],
      waiter: null,
      pending: new Map(),
    };
    found.touchedAt = now;
    entries.set(session, found);
    return found;
  };

  return {
    hello(session: string, client: string) {
      entry(session).client = client;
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

    async call(session: string, command: RelayCommand, timeoutMs: number): Promise<RelayOutcome> {
      const found = entry(session);
      return await new Promise((resolve) => {
        const timer = setTimeout(() => {
          found.pending.delete(command.id);
          found.queue = found.queue.filter((queued) => queued.id !== command.id);
          resolve({
            ok: false,
            error: `The editor tab did not answer within ${Math.round(timeoutMs / 1000)} s. Keep the tab open and in front, then call editor_status.`,
          });
        }, timeoutMs);
        found.pending.set(command.id, (outcome) => {
          clearTimeout(timer);
          resolve(outcome);
        });
        const { waiter } = found;
        if (waiter) {
          found.waiter = null;
          waiter(command);
        } else {
          found.queue.push(command);
        }
      });
    },

    async next(session: string, waitMs: number, signal: AbortSignal): Promise<RelayPoll> {
      const found = entry(session);
      found.seenAt = Date.now();
      const queued = found.queue.shift();
      if (queued) {
        return { command: queued, client: found.client };
      }
      found.waiter?.(null);
      return await new Promise((resolve) => {
        const finish = (command: RelayCommand | null) => {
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
        const timer = setTimeout(stop, waitMs);
        signal.addEventListener("abort", stop, { once: true });
        found.waiter = finish;
      });
    },

    resolve(session: string, id: string, outcome: RelayOutcome) {
      const found = entry(session);
      found.seenAt = Date.now();
      found.pending.get(id)?.(outcome);
      found.pending.delete(id);
    },
  };
}

declare global {
  var relayStore: ReturnType<typeof memoryStore> | undefined;
}

globalThis.relayStore ??= memoryStore();

export const relay = globalThis.relayStore;
