"use client";

import { createSessionStorage } from "@ui-sdk/core";
import { useSyncExternalStore } from "react";

import type { AgentStep } from "../contract";
import type { RelayCommand, RelayPoll } from "../mcp-tools";
import type { EditSession } from "../session";
import type { LinkBook, RunOutcome } from "./link-run";
import { newBook, noteTimeline, runCommand } from "./link-run";

interface LinkState {
  relay: "connecting" | "online" | "offline";
  client: string | null;
  lastCallAt: number | null;
}

export interface AgentLink {
  get(): LinkState;
  subscribe(listener: () => void): () => void;
  connect(): void;
  resume(): void;
  stop(): void;
  reset(): void;
}

const tokenStore = createSessionStorage("fieldcut.agentLink");
const RETRY_MS = 2000;
const FRESH: LinkState = { relay: "connecting", client: null, lastCallAt: null };

const sleep = async (ms: number) => await new Promise((resolve) => setTimeout(resolve, ms));

function mintToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  tokenStore.set(token);
  return token;
}

const readToken = () => tokenStore.get() ?? "";

async function serve(session: EditSession, book: LinkBook, command: RelayCommand) {
  if (session.timeline) {
    noteTimeline(book, session.timeline);
  }
  const step: AgentStep = {
    id: `mcp-${command.id}`,
    tool: command.tool,
    args: command.args,
    status: "running",
    model: session.model,
    servedBy: `${command.client} via MCP`,
  };
  session.link.track(step);
  const started = performance.now();
  const { outcome, frameUrl } = await runCommand(session, book, command).catch(
    (error: Error): RunOutcome => ({ outcome: { ok: false, error: error.message } }),
  );
  session.link.track({
    ...step,
    status: outcome.ok ? "ok" : "error",
    ms: Math.round(performance.now() - started),
    result: outcome.ok ? JSON.stringify(outcome.result).slice(0, 400) : outcome.error,
    frameUrl,
  });
  return outcome;
}

export function createAgentLink(current: () => EditSession): AgentLink {
  const book = newBook();
  let state = FRESH;
  let abort: AbortController | null = null;
  const listeners = new Set<() => void>();
  const update = (next: Partial<LinkState>) => {
    const merged = { ...state, ...next };
    if (
      merged.relay === state.relay &&
      merged.client === state.client &&
      merged.lastCallAt === state.lastCallAt
    ) {
      return;
    }
    state = merged;
    for (const listener of listeners) {
      listener();
    }
  };

  async function poll(token: string, signal: AbortSignal) {
    const base = `/api/relay/${token}`;
    while (!signal.aborted) {
      try {
        const asked = Date.now();
        const response = await fetch(`${base}/next?wait=20`, { signal, cache: "no-store" });
        update({ relay: response.ok ? "online" : "offline" });
        if (!response.ok) {
          await sleep(RETRY_MS);
          continue;
        }
        const next: RelayPoll = await response.json();
        if (next.client) {
          update({ client: next.client });
        }
        if (!next.command) {
          if (Date.now() - asked < 1000) {
            await sleep(RETRY_MS);
          }
          continue;
        }
        update({ client: next.command.client, lastCallAt: Date.now() });
        const outcome = await serve(current(), book, next.command);
        await fetch(`${base}/result`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: next.command.id, outcome }),
          signal,
        });
      } catch {
        if (signal.aborted) {
          return;
        }
        update({ relay: "offline" });
        await sleep(RETRY_MS);
      }
    }
  }

  function start(token: string) {
    abort?.abort();
    abort = new AbortController();
    poll(token, abort.signal);
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    connect() {
      const token = tokenStore.get() ?? mintToken();
      if (!abort && current().link.editor()) {
        start(token);
      }
    },
    resume() {
      const token = tokenStore.get();
      if (token) {
        start(token);
      }
    },
    stop() {
      abort?.abort();
      abort = null;
    },
    reset() {
      update(FRESH);
      const token = mintToken();
      if (abort) {
        start(token);
      }
    },
  };
}

export function useAgentToken(): string {
  return useSyncExternalStore(tokenStore.subscribe, readToken, () => "");
}
