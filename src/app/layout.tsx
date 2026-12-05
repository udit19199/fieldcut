import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import type { ReactNode } from "react";
import { Rail } from "@/components/rail";
import { CommandMenu } from "@/components/shell/command-menu";
import { SkipLink } from "@/components/shell/skip-link";
import { Toaster } from "@/components/shell/toasts";
import { Warmup } from "@/components/shell/warm";
import { filmcraftAssets } from "./filmcraft-assets";
import "./globals.css";

const sans = Inter({ subsets: ["latin"], variable: "--font-inter", axes: ["opsz"] });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: { default: "Fieldcut", template: "%s · Fieldcut" },
  description: "Generate a video, then cut it with an open AI editor.",
};

export const viewport: Viewport = {
  themeColor: "#07070a",
  viewportFit: "cover",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh bg-bg text-text">
        <SkipLink />
        <Rail />
        <main className="min-h-dvh pb-[calc(60px+env(safe-area-inset-bottom))] md:pb-0 md:pl-(--rail)">
          {children}
        </main>
        <CommandMenu />
        <Toaster />
        <Warmup files={await filmcraftAssets()} />
      </body>
    </html>
  );
}
