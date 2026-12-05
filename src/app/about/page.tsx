import type { Metadata } from "next";
import { Credits } from "@/components/credits";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-10 md:px-8 md:py-16">
      <h1 className="text-3xl font-semibold tracking-[-0.03em]">About</h1>
      <p className="max-w-[60ch] text-pretty text-base text-muted">
        Fieldcut generates video from a prompt, then lets an open AI model edit it inside the FilmCraft editor
        from plain instructions. Hook Lab cuts three different openings of an advert and ranks them.
      </p>
      <Credits />
    </div>
  );
}
