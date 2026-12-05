import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { Rail } from "@/components/rail";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: { default: "Fieldcut", template: "%s · Fieldcut" },
  description: "Generate a video, then cut it with an open AI editor.",
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh bg-bg text-text">
        <Rail />
        <main className="min-h-dvh pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0 md:pl-20">
          {children}
        </main>
      </body>
    </html>
  );
}
