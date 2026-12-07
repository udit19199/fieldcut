"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

const value = (data: FormData, name: string) => String(data.get(name) ?? "");

const nextPath = () => {
  const next = new URLSearchParams(window.location.search).get("next");
  const safe =
    next?.startsWith("/") === true &&
    !next.startsWith("//") &&
    !next.includes("\\") &&
    ![...next].some((char) => char.charCodeAt(0) < 32);
  return safe ? (next as string) : "/";
};

export default function SignInPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = await authClient.signIn.email({
      email: value(data, "email"),
      password: value(data, "password"),
    });
    if (result.error) {
      setError(result.error.message ?? "Could not sign in.");
    } else {
      router.push(nextPath());
    }
  }

  return (
    <form onSubmit={submit}>
      <h1>Sign in</h1>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error ? <p role="alert">{error}</p> : null}
      <button type="submit">Sign in</button>
      <p>
        No account? <Link href="/signup">Sign up</Link>
      </p>
    </form>
  );
}
