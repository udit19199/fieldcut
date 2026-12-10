import type { Metadata, Viewport } from "next";
import { Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";

import { CommandMenu } from "@/components/shell/command-menu";
import { PromptShortcut } from "@/components/shell/prompt-shortcut";
import { SkipLink } from "@/components/shell/skip-link";
import { Toaster } from "@/components/shell/toasts";
import { TopNav } from "@/components/shell/top-nav";
import { getPageSession } from "@/lib/server/page-auth";

import "./globals.css";

const mono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://fieldcut.uditagarwal.me"),
  title: { default: "Fieldcut", template: "%s · Fieldcut" },
  description: "Generate a video, then cut it with an open AI editor.",
  openGraph: { type: "website", siteName: "Fieldcut", url: "/" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#000",
  viewportFit: "cover",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await getPageSession();
  return (
    <html lang="en" className={mono.variable}>
      <body className="bg-bg text-text min-h-dvh">
        <SkipLink />
        <TopNav signedIn={session !== null} />
        <main id="content" tabIndex={-1} className="min-h-[calc(100dvh-var(--nav))]">
          {children}
        </main>
        <CommandMenu />
        <PromptShortcut />
        <Toaster />
      </body>
    </html>
  );
}
