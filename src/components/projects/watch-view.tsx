"use client";

import { useEffect, useState } from "react";

import type { JsonObject } from "@/lib/contract";

import { button } from "../ui";
import { FullPicture } from "../ui/picture";

type Event = {
  seq: number;
  actor: string;
  tool: string;
  args: JsonObject;
  summary: string;
  revision: number | null;
  created_at: string;
};

const time = (value: string) => new Date(value).toLocaleTimeString();

export function WatchView({ project, name, initial }: { project: string; name: string; initial: Event[] }) {
  const [events, setEvents] = useState(initial);
  const [frame, setFrame] = useState(initial.findLast((event) => event.tool === "render_frame")?.seq ?? 0);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const source = new EventSource(`/api/projects/${project}/events?after=${initial.at(-1)?.seq ?? 0}`);
    source.onopen = () => setLive(true);
    source.onerror = () => setLive(false);
    source.onmessage = (message) => {
      const event = JSON.parse(message.data) as Event;
      setEvents((list) => (list.some((seen) => seen.seq === event.seq) ? list : [...list, event]));
      if (event.tool === "render_frame") {
        setFrame(event.seq);
      }
    };
    return () => source.close();
  }, [project, initial]);
  const exported = events.findLast((event) => event.tool === "export")?.args.video_url;
  return (
    <div className="mx-auto grid w-full max-w-[1120px] gap-6 px-4 pt-6 pb-24 md:grid-cols-[1fr_360px] md:px-6">
      <section className="flex min-w-0 flex-col gap-4">
        <header className="flex items-baseline gap-3">
          <h1 className="text-h1 min-w-0 truncate">{name}</h1>
          <span className="text-meta text-muted flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-1.5 rounded-full ${live ? "bg-accent" : "bg-faint"}`} />
            {live ? "Live" : "Offline"}
          </span>
        </header>
        {typeof exported === "string" ? (
          <>
            <video
              key={exported}
              src={exported}
              controls
              muted
              playsInline
              className="bg-raised aspect-video w-full rounded-lg"
            />
            <a
              href={exported}
              download
              data-action="projects.download"
              className={`${button("secondary", "sm")} self-start`}
            >
              Download MP4
            </a>
          </>
        ) : null}
        {frame > 0 ? (
          <FullPicture
            src={`/api/projects/${project}/frame?v=${frame}`}
            alt="The latest frame the agent looked at"
            className="bg-raised w-full rounded-lg object-contain"
          />
        ) : null}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-meta text-soft font-medium">What the agent did</h2>
        {events.length ? (
          <ol className="flex flex-col gap-1.5">
            {[...events].reverse().map((event) => (
              <li key={event.seq} className="card rounded-md px-3 py-2">
                <p className="text-meta text-text break-words">{event.summary}</p>
                <p className="text-tag text-muted tnum">
                  {event.actor} · {time(event.created_at)}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-meta text-muted">Waiting for the agent's first step.</p>
        )}
      </section>
    </div>
  );
}
