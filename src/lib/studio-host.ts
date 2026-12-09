import type { LinkHost } from "./agent/link-run";
import { newBook, noteTimeline, runCommand } from "./agent/link-run";
import type { Editor, JsonObject, TimelineState } from "./contract";
import { createEditor } from "./filmcraft";
import { runLab } from "./hooklab";
import { clipFromFile } from "./library";
import type { RelayCommand } from "./mcp-tools";
import type { Media, Opening, StoryMedia } from "./studio";
import { STORY_SIZE } from "./studio";

const blobOf = ({ base64, type }: Media): Blob => new Blob([Uint8Array.fromBase64(base64)], { type });

const compose = async (editor: Editor, story: StoryMedia): Promise<TimelineState> =>
  await editor.loadStory({
    name: story.title,
    ...STORY_SIZE,
    voice: blobOf(story.voice),
    shots: story.shots.map(({ caption, seconds, media }) => ({ caption, seconds, media: blobOf(media) })),
  });

const open = async (editor: Editor, opening: Opening): Promise<TimelineState> =>
  opening.kind === "story"
    ? await compose(editor, opening.story)
    : await editor.load(
        await clipFromFile(
          new File([blobOf(opening.media)], opening.name, { type: opening.media.type }),
          "generated",
        ),
      );

export async function startStudio(frame: HTMLIFrameElement): Promise<void> {
  const editor = await createEditor(frame);
  const book = newBook();
  const variants = new Map<string, Uint8Array>();
  let busy = false;
  let creating = false;

  const host: LinkHost = {
    status: "ready",
    clip: null,
    timeline: null,
    brief: "",
    setBrief: () => {},
    link: {
      editor: () => editor,
      busy: () => busy || creating,
      act: async (kind, job) => {
        busy = true;
        host.status = kind;
        try {
          const result = await job(editor, new AbortController().signal);
          host.timeline = await editor.inspect();
          return result;
        } finally {
          busy = false;
          host.status = "ready";
        }
      },
      cutHooks: async (live, signal, brief) =>
        await runLab({
          editor: live,
          model: "deepseek-v4.1-flash",
          session: "studio",
          userKey: "",
          brief,
          shots: null,
          signal,
          projects: variants,
          update: () => {},
        }),
      variant: (id) => variants.get(id),
      exportRange: async (live, range, onProgress) => await live.exportMp4(range, onProgress),
      deliver: async (video) => ({
        video_url: await window.fieldcutSave(new Uint8Array(await video.arrayBuffer()).toBase64()),
      }),
    },
  };

  const replay = async (steps: Opening["replay"]): Promise<number> => {
    let done = 0;
    for (const step of steps) {
      const command = { ...step, id: crypto.randomUUID(), client: "replay" } as RelayCommand;
      if (!(await runCommand(host, book, command)).outcome.ok) {
        break;
      }
      done += 1;
    }
    return done;
  };

  const render = async (story: StoryMedia, timeline: TimelineState, progress: (done: number) => void) => {
    const video = await host.link.act(
      "exporting",
      async (live) => await live.exportMp4(null, (done) => progress(0.4 + 0.6 * done)),
    );
    return {
      ...(await host.link.deliver(video)),
      size_bytes: video.size,
      duration_s: timeline.durationS,
      revision: book.revision,
      title: story.title,
      voiceover: story.voiceover,
      shots: timeline.titles.map(({ text, startS, endS }) => ({
        caption: text,
        start_s: startS,
        end_s: endS,
      })),
      fal_cost_usd: story.falCostUsd,
    };
  };

  const create = async (progress: (done: number) => void): Promise<{ result: JsonObject }> => {
    const opening = await window.fieldcutPrepare();
    progress(0.4);
    const timeline = await host.link.act("busy", async (live) => await open(live, opening));
    const name = opening.kind === "story" ? opening.story.title : opening.name;
    host.clip = { name };
    noteTimeline(book, timeline);
    creating = false;
    if (opening.kind === "story" && opening.render) {
      return { result: await render(opening.story, timeline, progress) };
    }
    const replayed = await replay(opening.replay);
    return {
      result: {
        title: name,
        revision: book.revision,
        duration_s: (await editor.inspect()).durationS,
        replayed_steps: replayed,
        ...(replayed < opening.replay.length
          ? {
              note: `Restored ${replayed} of ${opening.replay.length} recorded edits; hook variants are not kept after a project closes.`,
            }
          : {}),
      },
    };
  };

  window.fieldcutStudio = {
    create: () => {
      creating = true;
      return book.jobs.start(
        "create",
        async (progress) =>
          await create(progress).finally(() => {
            creating = false;
          }),
      );
    },
    idle: () => !host.link.busy(),
    run: async (command) => (await runCommand(host, book, command)).outcome,
  };
}
