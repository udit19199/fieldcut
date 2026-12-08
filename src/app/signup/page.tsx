import type { Metadata } from "next";

import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/auth-form";
import { getPageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignUpPage() {
  if (await getPageSession()) {
    redirect("/");
  }
  return <AuthForm mode="signup" />;
}
