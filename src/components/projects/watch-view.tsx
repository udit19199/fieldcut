"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

import { FAILED, HIDDEN } from "@/lib/activity";
import type { ProjectEvent } from "@/lib/server/projects";
import { createStore } from "@/lib/store";

import { button, FRAME } from "../ui";
import type { LedState } from "../ui/led";
import { Led } from "../ui/led";
import { FullPicture } from "../ui/picture";

const ROWS = 50;

const time = (value: string) =>
  new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export function WatchView({
  project,
  name,
  initial,
}: {
  project: string;
  name: string;
  initial: ProjectEvent[];
}) {
  const [feed] = useState(() =>
    createStore({ events: initial, stream: "waiting" as "waiting" | "open" | "error" }),
  );
  const subscribe = useCallback(
    (notify: () => void) => {
      const source = new EventSource(
        `/api/projects/${project}/events?after=${feed.initial.events.at(-1)?.seq ?? 0}`,
      );
      source.onopen = () => feed.set((value) => ({ ...value, stream: "open" }));
      source.onerror = () => feed.set((value) => ({ ...value, stream: "error" }));
      source.onmessage = (message) => {
        const event = JSON.parse(message.data) as ProjectEvent;
        feed.set((value) =>
          value.events.some((seen) => seen.seq === event.seq)
            ? value
            : { ...value, events: [...value.events, event] },
        );
      };
      const stop = feed.subscribe(notify);
      return () => {
        stop();
        source.close();
      };
    },
    [feed, project],
  );
  const [earlier, setEarlier] = useState(false);
  const { events, stream } = useSyncExternalStore(subscribe, feed.get, () => feed.initial);
  const frame = events.findLast((event) => event.tool === "render_frame")?.seq ?? 0;
  const exported = events.findLast((event) => event.tool === "export")?.args.video_url;
  const shown = events.filter((event) => !HIDDEN.has(event.tool) || event.summary.startsWith(FAILED));
  const failed = shown.at(-1)?.summary.startsWith(FAILED) ?? false;
  const [status, led]: [string, LedState] =
    typeof exported === "string"
      ? ["Exported", "done"]
      : failed
        ? ["Failed", "failed"]
        : stream === "error"
          ? ["Offline", "waiting"]
          : shown.length
            ? ["Live", "live"]
            : ["Waiting", "waiting"];
  const rows = shown.toReversed();
  const settled = feed.initial.events.at(-1)?.seq ?? 0;
  return (
    <div className="mx-auto grid w-full max-w-[1120px] gap-6 px-4 pt-6 pb-24 md:grid-cols-[1fr_360px] md:px-6">
      <section className="flex min-w-0 flex-col gap-4">
        <header className="flex items-baseline gap-3">
          <h1 className="text-h1 min-w-0 truncate">{name}</h1>
          <Led state={led}>{status}</Led>
        </header>
        <div className={FRAME}>
          {typeof exported === "string" ? (
            <video key={exported} src={exported} controls muted playsInline className="size-full" />
          ) : frame > 0 ? (
            <FullPicture
              src={`/api/projects/${project}/frame?v=${frame}`}
              alt="The latest frame the agent looked at"
              className="size-full object-contain"
            />
          ) : null}
        </div>
        {typeof exported === "string" ? (
          <a
            href={exported}
            download
            data-action="projects.download"
            className={`${button("primary", "sm")} self-start`}
          >
            Download MP4
          </a>
        ) : null}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="legend">What the agent did</h2>
        {rows.length ? (
          <ol className="flex flex-col gap-1.5">
            {rows.slice(0, earlier ? undefined : ROWS).map((event) => (
              <li
                key={event.seq}
                className={`${event.seq > settled ? "arrive" : ""} card flex items-baseline gap-3 rounded-lg px-3 py-2`}
              >
                <span className="self-center">
                  <Led state={event.summary.startsWith(FAILED) ? "failed" : "done"} />
                </span>
                {event.summary.startsWith(FAILED) && (
                  <span className="legend text-text shrink-0">Failed</span>
                )}
                <p className="text-meta text-text min-w-0 flex-1 break-words">{event.summary}</p>
                <p className="legend tnum shrink-0">{time(event.created_at)}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-meta text-muted">Waiting for the agent's first step.</p>
        )}
        {rows.length > ROWS && !earlier ? (
          <button
            type="button"
            onClick={() => setEarlier(true)}
            className={`${button("ghost", "sm")} self-start`}
          >
            Show earlier
          </button>
        ) : null}
      </section>
    </div>
  );
}
