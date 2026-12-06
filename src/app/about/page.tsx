import type { Metadata } from "next";
import { Credits } from "@/components/credits";
import { IntentLink } from "@/components/intent-link";
import { kbd } from "@/components/ui";

export const metadata: Metadata = { title: "About" };

const SHORTCUTS: [string, string][] = [
  ["⌘ K", "Search pages and actions"],
  ["/", "Focus the prompt or the instruction box"],
  ["↵", "Generate, or send an instruction"],
  ["⇧ ↵", "New line"],
  ["⌘ .", "Show or hide the assistant panel"],
  ["esc", "Close a menu or dialog"],
];

export default function AboutPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-12 px-4 py-10 md:px-6 md:py-16">
      <div className="flex flex-col gap-4">
        <h1 className="text-h1">About Fieldcut</h1>
        <p className="max-w-[60ch] text-soft">
          Fieldcut generates video from a prompt, then lets an open-weight model edit it inside the FilmCraft
          editor from plain instructions, one visible tool call at a time.{" "}
          <IntentLink
            href="/edit?sample=car-fragrance&tab=hooks"
            className="text-text underline decoration-line-strong underline-offset-4 hover:decoration-text"
          >
            Hook Lab
          </IntentLink>{" "}
          cuts three different openings of an advert, exports a preview of each and ranks them.
        </p>
      </div>
      <section aria-labelledby="keys" className="flex flex-col gap-3">
        <h2 id="keys" className="text-h2">
          Keyboard
        </h2>
        <dl className="card divide-y divide-line-soft rounded-lg">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-meta text-soft">{action}</dt>
              <dd className="flex gap-1">
                {keys.split(" ").map((key) => (
                  <span key={key} className={kbd}>
                    {key}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="credits" className="flex flex-col gap-3">
        <h2 id="credits" className="text-h2">
          Credits
        </h2>
        <Credits />
      </section>
    </div>
  );
}
