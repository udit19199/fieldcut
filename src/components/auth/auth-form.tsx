"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";
import { safeNext } from "@/lib/safe-next";

import { button, field } from "../ui";

const value = (data: FormData, name: string) => String(data.get(name) ?? "");

const nextPath = () => safeNext(new URLSearchParams(window.location.search).get("next"));

const continueUrl = (data: unknown): string | null =>
  typeof data === "object" &&
  data !== null &&
  "url" in data &&
  "redirect" in data &&
  typeof data.url === "string"
    ? data.url
    : null;

const COPY = {
  signup: {
    title: "Sign up",
    lead: "Create an account to generate and edit video.",
    action: "Sign up",
    busy: "Signing up",
    footer: "Already have an account?",
    link: "Sign in",
    href: "/signin",
  },
  signin: {
    title: "Sign in",
    lead: "Welcome back.",
    action: "Sign in",
    busy: "Signing in",
    footer: "No account?",
    link: "Sign up",
    href: "/signup",
  },
};

export function AuthForm({ mode }: { mode: "signup" | "signin" }) {
  const copy = COPY[mode];
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [search, setSearch] = useState("");
  useEffect(() => {
    setSearch(new URLSearchParams(window.location.search).has("sig") ? window.location.search : "");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    setPending(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    const result =
      mode === "signup"
        ? await authClient.signUp.email({
            name: value(data, "name"),
            email: value(data, "email"),
            password: value(data, "password"),
          })
        : await authClient.signIn.email({
            email: value(data, "email"),
            password: value(data, "password"),
          });
    const oauthTarget = continueUrl(result.data);
    if (result.error) {
      setError(result.error.message ?? (mode === "signup" ? "Could not sign up." : "Could not sign in."));
      setPending(false);
    } else if (oauthTarget) {
      window.location.assign(oauthTarget);
    } else {
      router.push(mode === "signin" ? nextPath() : "/");
      router.refresh();
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-var(--nav))] items-center justify-center px-4 py-12">
      <div className="w-full max-w-[380px]">
        <header className="mb-7 text-center">
          <h1 className="text-h1">{copy.title}</h1>
          <p className="text-meta text-muted mt-2">{copy.lead}</p>
        </header>
        <form method="post" onSubmit={submit} className="card flex flex-col gap-4 rounded-lg p-5">
          {mode === "signup" && (
            <label className="flex flex-col gap-1.5">
              <span className="text-meta text-soft">Name</span>
              <input name="name" autoComplete="name" required className={field} />
            </label>
          )}
          <label className="flex flex-col gap-1.5">
            <span className="text-meta text-soft">Email</span>
            <input name="email" type="email" autoComplete="email" required className={field} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-meta text-soft">Password</span>
            <input
              name="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={mode === "signup" ? 8 : undefined}
              required
              className={field}
            />
          </label>
          {error ? (
            <p
              role="alert"
              className="text-meta text-text bg-raised flex items-start gap-2 rounded-md px-3 py-2"
            >
              <span aria-hidden="true" className="bg-text mt-1.5 size-1.5 flex-none rounded-full" />
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={pending} className={`${button("primary")} mt-1 w-full`}>
            {pending ? <span aria-hidden="true" className="spinner size-4" /> : null}
            {pending ? copy.busy : copy.action}
          </button>
        </form>
        <p className="text-meta text-muted mt-6 text-center">
          {copy.footer}{" "}
          <Link
            href={`${copy.href}${search}`}
            className="text-text decoration-line-strong hover:decoration-text underline underline-offset-4"
          >
            {copy.link}
          </Link>
        </p>
      </div>
    </div>
  );
}
