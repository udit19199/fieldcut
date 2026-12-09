import type { LinkHost } from "./agent/link-run";
import { newBook, noteTimeline, runCommand } from "./agent/link-run";
import type { Editor, JsonObject, TimelineState } from "./contract";
import { createEditor } from "./filmcraft";
import type { Media, StoryMedia } from "./studio";
import { STORY_SIZE } from "./studio";

const blobOf = ({ base64, type }: Media): Blob => new Blob([Uint8Array.fromBase64(base64)], { type });

const compose = async (editor: Editor, story: StoryMedia): Promise<TimelineState> =>
  await editor.loadStory({
    name: story.title,
    ...STORY_SIZE,
    voice: blobOf(story.voice),
    shots: story.shots.map(({ caption, seconds, media }) => ({ caption, seconds, media: blobOf(media) })),
  });

export async function startStudio(frame: HTMLIFrameElement): Promise<void> {
  const editor = await createEditor(frame);
  const book = newBook();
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
      cutHooks: async () => {
        throw new Error("The Hook Lab is not available on generated projects yet.");
      },
      variant: () => undefined,
      exportRange: async (live, range, onProgress) => await live.exportMp4(range, onProgress),
      deliver: async (video) => ({
        video_url: await window.fieldcutSave(new Uint8Array(await video.arrayBuffer()).toBase64()),
      }),
    },
  };

  const create = async (progress: (done: number) => void): Promise<{ result: JsonObject }> => {
    const story = await window.fieldcutPrepare();
    progress(0.4);
    const timeline = await host.link.act("busy", async (live) => await compose(live, story));
    host.clip = { name: story.title };
    noteTimeline(book, timeline);
    creating = false;
    const video = await host.link.act(
      "exporting",
      async (live) => await live.exportMp4(null, (done) => progress(0.4 + 0.6 * done)),
    );
    return {
      result: {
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
