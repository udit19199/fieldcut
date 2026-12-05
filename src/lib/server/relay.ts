import type { RelayCommand, RelayOutcome, RelayPoll } from "@/lib/mcp-tools";

export interface RelayStore {
  hello(session: string, client: string): void;
  connected(session: string): boolean;
  client(session: string): string | null;
  call(session: string, command: RelayCommand, timeoutMs: number): Promise<RelayOutcome>;
  next(session: string, waitMs: number, signal: AbortSignal): Promise<RelayPoll>;
  resolve(session: string, id: string, outcome: RelayOutcome): boolean;
}

const SEEN_MS = 30_000;
const IDLE_MS = 3_600_000;
const MAX_QUEUE = 8;

type Entry = {
  seenAt: number;
  touchedAt: number;
  client: string | null;
  queue: RelayCommand[];
  waiter: ((command: RelayCommand | null) => void) | null;
  pending: Map<string, (outcome: RelayOutcome) => void>;
};

export const SESSION_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

function memoryStore(): RelayStore {
  const entries = new Map<string, Entry>();
  let sweptAt = 0;

  const entry = (session: string): Entry => {
    const now = Date.now();
    if (now - sweptAt > 60_000) {
      sweptAt = now;
      for (const [key, value] of entries) {
        if (now - value.touchedAt > IDLE_MS && value.pending.size === 0) entries.delete(key);
      }
    }
    const found = entries.get(session) ?? {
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
    hello(session, client) {
      entry(session).client = client;
    },

    connected(session) {
      const found = entries.get(session);
      if (!found) return false;
      const working = found.pending.size > found.queue.length;
      return Boolean(found.waiter) || working || Date.now() - found.seenAt < SEEN_MS;
    },

    client(session) {
      return entries.get(session)?.client ?? null;
    },

    call(session, command, timeoutMs) {
      const found = entry(session);
      if (found.queue.length >= MAX_QUEUE) {
        return Promise.resolve({ ok: false, error: "Too many calls are waiting for the editor tab. Wait." });
      }
      return new Promise<RelayOutcome>((resolve) => {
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
        const waiter = found.waiter;
        if (waiter) {
          found.waiter = null;
          waiter(command);
        } else {
          found.queue.push(command);
        }
      });
    },

    next(session, waitMs, signal) {
      const found = entry(session);
      found.seenAt = Date.now();
      const queued = found.queue.shift();
      if (queued) return Promise.resolve({ command: queued, client: found.client });
      found.waiter?.(null);
      return new Promise<RelayPoll>((resolve) => {
        const finish = (command: RelayCommand | null) => {
          clearTimeout(timer);
          signal.removeEventListener("abort", stop);
          if (found.waiter === finish) found.waiter = null;
          found.seenAt = Date.now();
          resolve({ command, client: found.client });
        };
        const stop = () => finish(null);
        const timer = setTimeout(stop, waitMs);
        signal.addEventListener("abort", stop, { once: true });
        found.waiter = finish;
      });
    },

    resolve(session, id, outcome) {
      const found = entry(session);
      found.seenAt = Date.now();
      const settle = found.pending.get(id);
      if (!settle) return false;
      found.pending.delete(id);
      settle(outcome);
      return true;
    },
  };
}

const shared = globalThis as typeof globalThis & { relayStore?: RelayStore };

export const relay: RelayStore = shared.relayStore ?? memoryStore();
shared.relayStore = relay;
