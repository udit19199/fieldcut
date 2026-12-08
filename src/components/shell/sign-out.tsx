"use client";

import { Button } from "@ui-sdk/react/button";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useTransition } from "react";

import { authClient } from "@/lib/auth-client";

import { toast } from "./toasts";

export function SignOut({ className, children }: { className?: string; children: ReactNode }) {
  const router = useRouter();
  const [navigating, navigate] = useTransition();

  async function signOut() {
    const { error } = await authClient.signOut();
    if (error) {
      toast({ text: "Could not sign out. Check your connection and try again.", tone: "error" });
      return;
    }
    navigate(() => {
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <Button
      onClick={signOut}
      disabled={navigating}
      focusableWhenDisabled
      pendingAnnouncement="Signing out"
      className={className}
    >
      {children}
    </Button>
  );
}
