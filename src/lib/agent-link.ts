"use client";

import { createSessionStorage } from "@ui-sdk/core";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { type LinkBook, newBook, noteTimeline, runCommand } from "./agent-link-run";
import type { AgentStep } from "./contract";
import type { RelayCommand, RelayOutcome, RelayPoll } from "./mcp-tools";
import type { EditSession } from "./session";

export type AgentLink = {
  token: string;
  relay: "connecting" | "online" | "offline";
  client: string | null;
  lastCallAt: number | null;
  reset(): void;
};

type LinkState = Pick<AgentLink, "relay" | "client" | "lastCallAt">;

const tokenStore = createSessionStorage("fieldcut.agentLink");
const RETRY_MS = 2000;
const FRESH: LinkState = { relay: "connecting", client: null, lastCallAt: null };

let minted = "";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function mintToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  minted = token;
  tokenStore.set(token);
  return token;
}

const readToken = () => tokenStore.get() ?? (minted || mintToken());

async function serve(session: EditSession, book: LinkBook, command: RelayCommand) {
  if (session.timeline) noteTimeline(book, session.timeline);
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
  const { outcome, frameUrl } = await runCommand(session, book, command).catch((error: unknown) => ({
    outcome: { ok: false as const, error: error instanceof Error ? error.message : String(error) },
    frameUrl: undefined,
  }));
  session.link.track({
    ...step,
    status: outcome.ok ? "ok" : "error",
    ms: Math.round(performance.now() - started),
    result: outcome.ok ? JSON.stringify(outcome.result).slice(0, 400) : outcome.error,
    frameUrl,
  });
  return outcome;
}

function createLink(serveCommand: (command: RelayCommand) => Promise<RelayOutcome>) {
  let state = FRESH;
  const listeners = new Set<() => void>();
  const update = (next: Partial<LinkState>) => {
    if ((Object.keys(next) as (keyof LinkState)[]).every((key) => next[key] === state[key])) return;
    state = { ...state, ...next };
    for (const listener of listeners) listener();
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
        const next = (await response.json()) as RelayPoll;
        if (next.client) update({ client: next.client });
        if (!next.command) {
          if (Date.now() - asked < 1000) await sleep(RETRY_MS);
          continue;
        }
        update({ client: next.command.client, lastCallAt: Date.now() });
        const outcome = await serveCommand(next.command);
        await fetch(`${base}/result`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: next.command.id, outcome }),
          signal,
        });
      } catch {
        if (signal.aborted) return;
        update({ relay: "offline" });
        await sleep(RETRY_MS);
      }
    }
  }

  return {
    get: () => state,
    idle: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    polling: (token: string) => (listener: () => void) => {
      listeners.add(listener);
      const abort = new AbortController();
      poll(token, abort.signal);
      return () => {
        listeners.delete(listener);
        abort.abort();
      };
    },
    reset() {
      update(FRESH);
      mintToken();
    },
  };
}

export function useAgentLink(session: EditSession): AgentLink {
  const token = useSyncExternalStore(tokenStore.subscribe, readToken, () => "");
  const latest = useRef(session);
  latest.current = session;
  const [link] = useState(() => {
    const book = newBook();
    return createLink((command) => serve(latest.current, book, command));
  });
  const ready = session.status !== "loading";
  const subscribe = useMemo(() => (token && ready ? link.polling(token) : link.idle), [link, token, ready]);
  const state = useSyncExternalStore(subscribe, link.get, link.get);
  return { token, ...state, reset: link.reset };
}
