"use client";

import { Checkbox, CheckboxGroup, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import Link from "next/link";
import type { FormEvent, ReactNode } from "react";
import { useEffect, useState } from "react";

import type { SavedKey } from "@/lib/account-keys";
import { accountKeys, loadKeys } from "@/lib/account-keys";
import { useStore } from "@/lib/store";

import { button, field, heading } from "../ui";
import { IconChevron } from "../ui/icons";

type Token = {
  id: string;
  name: string;
  start: string;
  scopes: string[];
  expires_at: string | null;
  last_used_at: string | null;
};
type Connected = { client_id: string; name: string; scopes: string[]; connected_at: string };
type Entry = {
  id: string;
  kind: string;
  detail: string;
  reserved_usd: number;
  actual_usd: number | null;
  status: string;
  created_at: string;
};
type Spending = {
  daily_cap_usd: number;
  spent_today_usd: number;
  ledger: { entries: Entry[]; total_usd: number };
};

const LEGACY_FAL_KEY = "fieldcut.falKey";
const PERMISSIONS = [
  { scope: "fieldcut:read", label: "Read projects and spending" },
  { scope: "fieldcut:edit", label: "Edit and export" },
  { scope: "fieldcut:spend", label: "Spend on generation" },
];
const PROVIDERS: { provider: SavedKey["provider"]; label: string; note: string }[] = [
  { provider: "fal", label: "fal.ai", note: "Pays for images, clips and voice. Required to generate." },
  {
    provider: "opencode",
    label: "OpenCode Go",
    note: "Optional. Lets the video planner use your own OpenCode Go key.",
  },
];

const EXPIRIES = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "none", label: "No expiry" },
];

const money = (value: number) => `$${value.toFixed(2)}`;
const day = (value: string | null) => (value ? new Date(value).toLocaleDateString() : "never");

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "content-type": "application/json" } : undefined,
  });
  const body = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(body.error ?? "That did not work. Try again.");
  }
  return body;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className={heading}>{title}</h2>
      {children}
    </section>
  );
}

function Problem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-meta text-danger border-danger/40 flex gap-2 rounded-md border px-3 py-2">
      <span aria-hidden="true">×</span>
      {text}
    </p>
  ) : null;
}

function Confirm({ action, label, run }: { action: string; label: string; run: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      data-action={action}
      className={armed ? button("secondary", "xs") : button("ghost", "xs")}
      onBlur={() => setArmed(false)}
      onClick={() => (armed ? run() : setArmed(true))}
    >
      {armed ? `Confirm ${label.toLowerCase()}` : label}
    </button>
  );
}

function Copy({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      data-action="settings.copy"
      className={button("ghost", "xs")}
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

function Connect({ origin }: { origin: string }) {
  const commands = [
    { agent: "Claude Code", command: `claude mcp add --transport http fieldcut ${origin}/mcp` },
    { agent: "Codex", command: `codex mcp add fieldcut --url ${origin}/mcp && codex mcp login fieldcut` },
  ];
  return (
    <Section title="Connect an agent">
      <p className="text-meta text-muted">
        Run one command, then sign in once in the browser window it opens.
      </p>
      <ul className="flex flex-col gap-2">
        {commands.map(({ agent, command }) => (
          <li key={agent} className="card flex items-center gap-3 rounded-md px-3 py-2">
            <span className="text-meta text-soft w-24 shrink-0">{agent}</span>
            <code className="text-tag text-text min-w-0 flex-1 break-all font-mono">{command}</code>
            <Copy text={command} label="Copy" />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function KeyRow({
  provider,
  label,
  note,
  saved,
}: (typeof PROVIDERS)[number] & { saved: SavedKey | undefined }) {
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const key = String(new FormData(form).get("key") ?? "");
    setProblem(null);
    try {
      accountKeys.set(
        (
          await call<{ keys: SavedKey[] }>("/api/account/keys", {
            method: "PUT",
            body: JSON.stringify({ provider, key }),
          })
        ).keys,
      );
      form.reset();
      setEditing(false);
    } catch (error) {
      setProblem((error as Error).message);
    }
  }
  async function remove() {
    accountKeys.set(
      (await call<{ keys: SavedKey[] }>(`/api/account/keys?provider=${provider}`, { method: "DELETE" })).keys,
    );
  }
  return (
    <li className="card flex flex-col gap-2 rounded-md px-3 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-meta text-text font-medium">{label}</p>
          <p className="text-tag text-muted">{note}</p>
        </div>
        {saved && !editing ? (
          <>
            <span className="text-meta text-soft tnum font-mono">••••{saved.last4}</span>
            <button
              type="button"
              data-action="settings.key.replace"
              className={button("ghost", "xs")}
              onClick={() => setEditing(true)}
            >
              Replace
            </button>
            <Confirm action="settings.key.remove" label="Remove" run={remove} />
          </>
        ) : null}
      </div>
      {!saved || editing ? (
        <form onSubmit={save} className="flex gap-2">
          <input
            name="key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            required
            aria-label={`${label} key`}
            placeholder={`Paste your ${label} key`}
            className={field}
          />
          <button type="submit" data-action="settings.key.save" className={button("secondary")}>
            Save
          </button>
        </form>
      ) : null}
      <Problem text={problem} />
    </li>
  );
}

function Keys() {
  const keys = useStore(accountKeys);
  const [legacy, setLegacy] = useState<string | null>(null);
  useEffect(() => {
    loadKeys().catch(() => {});
    setLegacy(localStorage.getItem(LEGACY_FAL_KEY));
  }, []);
  async function move() {
    accountKeys.set(
      (
        await call<{ keys: SavedKey[] }>("/api/account/keys", {
          method: "PUT",
          body: JSON.stringify({ provider: "fal", key: legacy }),
        })
      ).keys,
    );
    localStorage.removeItem(LEGACY_FAL_KEY);
    setLegacy(null);
  }
  return (
    <Section title="Keys">
      <p className="text-meta text-muted">
        Stored encrypted. Fieldcut shows only the last four characters and never gives a key to an agent.
      </p>
      {legacy ? (
        <div className="card flex items-center gap-3 rounded-md px-3 py-2">
          <p className="text-meta text-soft flex-1">This browser still holds a fal.ai key from before.</p>
          <button
            type="button"
            data-action="settings.key.move"
            className={button("secondary", "sm")}
            onClick={move}
          >
            Move it to your account
          </button>
        </div>
      ) : null}
      <ul className="flex flex-col gap-2">
        {PROVIDERS.map((entry) => (
          <KeyRow
            key={entry.provider}
            {...entry}
            saved={keys?.find((key) => key.provider === entry.provider)}
          />
        ))}
      </ul>
      <Link href="/settings/agents" className="text-meta text-soft self-start underline underline-offset-4">
        Agents and tokens
      </Link>
    </Section>
  );
}

function SpendingSection() {
  const [spending, setSpending] = useState<Spending | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    call<Spending>("/api/account/spending").then(setSpending, () => {});
  }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(null);
    const value = Number(new FormData(event.currentTarget).get("cap"));
    try {
      setSpending(
        await call<Spending>("/api/account/spending", {
          method: "PUT",
          body: JSON.stringify({ daily_cap_usd: value }),
        }),
      );
    } catch (error) {
      setProblem((error as Error).message);
    }
  }
  if (!spending) {
    return null;
  }
  return (
    <Section title="Spending">
      <form onSubmit={save} className="flex items-end gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-meta text-soft">Daily cap, US dollars</span>
          <input
            name="cap"
            type="number"
            min={0.25}
            max={100}
            step={0.25}
            defaultValue={spending.daily_cap_usd}
            className={`${field} w-32 tnum`}
          />
        </label>
        <button type="submit" data-action="settings.cap.save" className={button("secondary")}>
          Save
        </button>
        <p className="text-meta text-muted tnum ml-auto">
          {money(spending.spent_today_usd)} of {money(spending.daily_cap_usd)} used today
        </p>
      </form>
      <Problem text={problem} />
      {spending.ledger.entries.length > 0 ? (
        <table className="text-meta w-full">
          <tbody>
            {spending.ledger.entries.slice(0, 20).map((entry) => (
              <tr key={entry.id} className="border-line-soft border-t">
                <td className="text-muted py-1.5 pr-3 tnum">{new Date(entry.created_at).toLocaleString()}</td>
                <td className="text-soft max-w-0 truncate py-1.5 pr-3">{entry.detail}</td>
                <td className="text-muted py-1.5 pr-3">{entry.status}</td>
                <td className="text-text py-1.5 text-right tnum">
                  {money(entry.actual_usd ?? entry.reserved_usd)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Section>
  );
}

function Agents() {
  const [agents, setAgents] = useState<Connected[] | null>(null);
  useEffect(() => {
    call<{ agents: Connected[] }>("/api/account/agents").then(
      ({ agents }) => setAgents(agents),
      () => {},
    );
  }, []);
  async function revoke(client: string) {
    setAgents(
      (
        await call<{ agents: Connected[] }>(`/api/account/agents?client=${encodeURIComponent(client)}`, {
          method: "DELETE",
        })
      ).agents,
    );
  }
  return (
    <Section title="Connected agents">
      {agents?.length ? (
        <ul className="flex flex-col gap-2">
          {agents.map((agent) => (
            <li key={agent.client_id} className="card flex items-center gap-3 rounded-md px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-meta text-text">{agent.name}</p>
                <p className="text-tag text-muted">
                  {agent.scopes.join(", ")} · since {day(agent.connected_at)}
                </p>
              </div>
              <Confirm action="settings.agent.revoke" label="Revoke" run={() => revoke(agent.client_id)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-meta text-muted">No agent is connected yet.</p>
      )}
    </Section>
  );
}

function Tokens() {
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    call<{ tokens: Token[] }>("/api/account/tokens").then(
      ({ tokens }) => setTokens(tokens),
      () => {},
    );
  }, []);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const expiry = String(data.get("expiry"));
    try {
      const reply = await call<{ token: string; tokens: Token[] }>("/api/account/tokens", {
        method: "POST",
        body: JSON.stringify({
          name: data.get("name"),
          scopes: data.getAll("scope"),
          expires_days: expiry === "none" ? null : Number(expiry),
        }),
      });
      setTokens(reply.tokens);
      setCreated(reply.token);
      form.reset();
    } catch (error) {
      setProblem((error as Error).message);
    }
  }
  async function revoke(id: string) {
    setTokens(
      (
        await call<{ tokens: Token[] }>(`/api/account/tokens?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        })
      ).tokens,
    );
  }
  return (
    <Section title="API tokens">
      <p className="text-meta text-muted">
        For agents that cannot sign in through the browser. Send it as Authorization: Bearer.
      </p>
      {created ? (
        <div className="card flex items-center gap-3 rounded-md px-3 py-2">
          <code className="text-tag text-text min-w-0 flex-1 break-all font-mono">{created}</code>
          <Copy text={created} label="Copy" />
          <span className="text-tag text-muted">Shown once</span>
        </div>
      ) : null}
      <form onSubmit={create} className="card flex flex-col gap-3 rounded-md px-3 py-3">
        <input
          name="name"
          required
          maxLength={60}
          placeholder="Name, e.g. laptop"
          aria-label="Token name"
          className={field}
        />
        <CheckboxGroup
          name="scope"
          aria-label="Permissions"
          defaultValue={["fieldcut:read", "fieldcut:edit"]}
          className="flex flex-wrap gap-4"
        >
          {PERMISSIONS.map(({ scope, label }) => (
            <label key={scope} className="text-meta text-soft flex items-center gap-2">
              <Checkbox
                value={scope}
                className="border-line-strong data-checked:bg-text data-checked:border-text flex size-4 items-center justify-center rounded-sm border"
              >
                <CheckboxIndicator className="text-bg text-tag leading-none">✓</CheckboxIndicator>
              </Checkbox>
              {label}
            </label>
          ))}
        </CheckboxGroup>
        <div className="flex items-center gap-3">
          <Select name="expiry" items={EXPIRIES} defaultValue="90">
            <SelectTrigger
              aria-label="Expires"
              className={`${field} flex max-w-40 items-center justify-between text-left`}
            >
              <SelectValue />
              <span className="text-muted [&_svg]:size-3">
                <IconChevron />
              </span>
            </SelectTrigger>
            <SelectContent className="pop float text-text m-0 flex flex-col rounded-lg p-1">
              {EXPIRIES.map((expiry) => (
                <SelectItem
                  key={expiry.value}
                  value={expiry.value}
                  className="text-meta text-soft data-selected:text-text data-highlighted:bg-hover data-highlighted:text-text flex h-8 cursor-default items-center rounded-sm px-2.5"
                >
                  {expiry.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button
            type="submit"
            data-action="settings.token.create"
            className={`${button("primary")} ml-auto`}
          >
            Create token
          </button>
        </div>
        <Problem text={problem} />
      </form>
      {tokens?.length ? (
        <ul className="flex flex-col gap-2">
          {tokens.map((token) => (
            <li key={token.id} className="card flex items-center gap-3 rounded-md px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-meta text-text">
                  {token.name} <span className="text-muted font-mono">{token.start}…</span>
                </p>
                <p className="text-tag text-muted">
                  {token.scopes.join(", ")} · used {day(token.last_used_at)} · expires{" "}
                  {token.expires_at ? day(token.expires_at) : "never"}
                </p>
              </div>
              <Confirm action="settings.token.revoke" label="Revoke" run={() => revoke(token.id)} />
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  );
}

const PAGE = "mx-auto flex w-full max-w-[720px] flex-col gap-10 px-4 pt-6 pb-24 md:px-6";

export function SettingsView() {
  return (
    <div className={PAGE}>
      <h1 className="text-h1">Settings</h1>
      <Keys />
      <SpendingSection />
    </div>
  );
}

export function AgentsView({ origin }: { origin: string }) {
  return (
    <div className={PAGE}>
      <h1 className="text-h1">Agents and tokens</h1>
      <Connect origin={origin} />
      <Agents />
      <Tokens />
    </div>
  );
}
