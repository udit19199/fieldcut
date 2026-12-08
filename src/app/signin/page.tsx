import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/auth-form";
import { safeNext } from "@/lib/safe-next";
import { getPageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
  if (await getPageSession()) {
    const { next } = await searchParams;
    redirect(safeNext(typeof next === "string" ? next : null));
  }
  return <AuthForm mode="signin" />;
}
