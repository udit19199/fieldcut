"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

const value = (data: FormData, name: string) => String(data.get(name) ?? "");

export default function SignUpPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = await authClient.signUp.email({
      name: value(data, "name"),
      email: value(data, "email"),
      password: value(data, "password"),
    });
    if (result.error) {
      setError(result.error.message ?? "Could not sign up.");
    } else {
      router.push("/");
    }
  }

  return (
    <form onSubmit={submit}>
      <h1>Sign up</h1>
      <label>
        Name
        <input name="name" autoComplete="name" required />
      </label>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      {error ? <p role="alert">{error}</p> : null}
      <button type="submit">Sign up</button>
      <p>
        Already have an account? <Link href="/signin">Sign in</Link>
      </p>
    </form>
  );
}
