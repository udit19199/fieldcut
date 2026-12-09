"use client";

import { useState } from "react";

import { button } from "../ui";

type Props =
  | { expired: true }
  | {
      expired?: false;
      account: string;
      client: string;
      clientHost: string | null;
      redirectHost: string;
      scopes: string[];
      oauthQuery: string;
    };

const EXPIRED = "This sign-in request expired or was changed. Start again from your agent.";

export function ConsentView(props: Props) {
  const [pending, setPending] = useState<boolean | "allow">(false);
  const [dead, setDead] = useState<string | null>(null);
  if (dead || props.expired) {
    return (
      <div className="flex min-h-[calc(100dvh-var(--nav))] items-center justify-center px-4 py-12">
        <p role="alert" className="text-meta text-muted max-w-[380px] text-center">
          {dead ?? EXPIRED}
        </p>
      </div>
    );
  }
  async function answer(accept: boolean) {
    if (props.expired) {
      return;
    }
    setPending(accept ? "allow" : true);
    const res = await fetch("/api/auth/oauth2/consent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accept, oauth_query: props.oauthQuery }),
    });
    const body = (await res.json()) as { url?: string; message?: string; error_description?: string };
    if (res.ok && body.url) {
      window.location.assign(body.url);
      return;
    }
    setDead(body.error_description ?? body.message ?? "That did not work. Start again from your agent.");
  }
  return (
    <div className="flex min-h-[calc(100dvh-var(--nav))] items-center justify-center px-4 py-12">
      <div className="w-full max-w-[420px]">
        <header className="mb-7 text-center">
          <h1 className="text-h1 break-words">
            Connect {props.clientHost ? props.client : props.redirectHost}
          </h1>
          <p className="text-meta text-muted mt-2 break-words">It will act for {props.account}.</p>
        </header>
        <div className="card flex flex-col gap-4 rounded-lg p-5">
          <ul className="flex flex-col gap-2">
            {props.scopes.map((scope) => (
              <li key={scope} className="text-meta text-soft flex items-start gap-2">
                <span aria-hidden="true" className="bg-muted mt-1.5 size-1.5 flex-none rounded-full" />
                {scope}
              </li>
            ))}
          </ul>
          <p className="text-meta text-soft break-words">
            Sends you back to <span className="text-text">{props.redirectHost}</span>
          </p>
          <p className="text-tag text-muted break-words">
            {props.clientHost
              ? `Client from ${props.clientHost}.`
              : `Unverified client. It calls itself ${props.client}.`}{" "}
            Your API keys are never shared.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              data-action="consent.deny"
              disabled={pending !== false}
              className={`${button("secondary", "sm")} flex-1`}
              onClick={() => answer(false)}
            >
              Deny
            </button>
            <button
              type="button"
              data-action="consent.allow"
              disabled={pending !== false}
              className={`${button("primary", "sm")} flex-1`}
              onClick={() => answer(true)}
            >
              {pending === "allow" && <span className="spinner size-3.5" />}
              {pending === "allow" ? "Allowing…" : "Allow"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
