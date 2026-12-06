"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type LinkBook, newBook, noteTimeline, runCommand } from "./agent-link-run";
import type { AgentStep } from "./contract";
import type { RelayCommand, RelayPoll } from "./mcp-tools";
import type { EditSession } from "./session";

export type AgentLink = {
  token: string;
  relay: "connecting" | "online" | "offline";
  client: string | null;
  lastCallAt: number | null;
  reset(): void;
};

const TOKEN_STORE = "fieldcut.agentLink";
const RETRY_MS = 2000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function mintToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  sessionStorage.setItem(TOKEN_STORE, token);
  return token;
}

async function serve(session: EditSession, book: LinkBook, command: RelayCommand) {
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

export function useAgentLink(session: EditSession): AgentLink {
  const [token, setToken] = useState("");
  const [relay, setRelay] = useState<AgentLink["relay"]>("connecting");
  const [client, setClient] = useState<string | null>(null);
  const [lastCallAt, setLastCallAt] = useState<number | null>(null);
  const latest = useRef(session);
  latest.current = session;
  const book = useRef<LinkBook>(newBook());
  const instructed = useRef(false);
  const ready = session.status !== "loading";

  useEffect(() => {
    setToken(sessionStorage.getItem(TOKEN_STORE) ?? mintToken());
  }, []);

  useEffect(() => {
    if (session.timeline) noteTimeline(book.current, session.timeline);
  }, [session.timeline]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const instruction = url.searchParams.get("instruction");
    if (!instruction || instructed.current || !session.clip || session.status !== "ready") return;
    instructed.current = true;
    url.searchParams.delete("instruction");
    window.history.replaceState(window.history.state, "", url);
    latest.current.send(instruction);
  }, [session.clip, session.status]);

  useEffect(() => {
    if (!token || !ready) return;
    const abort = new AbortController();
    const base = `/api/relay/${token}`;
    (async () => {
      while (!abort.signal.aborted) {
        try {
          const asked = Date.now();
          const response = await fetch(`${base}/next?wait=20`, { signal: abort.signal, cache: "no-store" });
          setRelay(response.ok ? "online" : "offline");
          if (!response.ok) {
            await sleep(RETRY_MS);
            continue;
          }
          const poll = (await response.json()) as RelayPoll;
          if (poll.client) setClient(poll.client);
          if (!poll.command) {
            if (Date.now() - asked < 1000) await sleep(RETRY_MS);
            continue;
          }
          setClient(poll.command.client);
          setLastCallAt(Date.now());
          const outcome = await serve(latest.current, book.current, poll.command);
          await fetch(`${base}/result`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id: poll.command.id, outcome }),
            signal: abort.signal,
          });
        } catch {
          if (abort.signal.aborted) return;
          setRelay("offline");
          await sleep(RETRY_MS);
        }
      }
    })();
    return () => abort.abort();
  }, [token, ready]);

  const reset = useCallback(() => {
    setClient(null);
    setLastCallAt(null);
    setRelay("connecting");
    setToken(mintToken());
  }, []);

  return { token, relay, client, lastCallAt, reset };
}
