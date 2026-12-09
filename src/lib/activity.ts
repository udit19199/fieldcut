import type { JsonObject } from "@/lib/contract";

const clock = (seconds: unknown) => {
  const s = Number(seconds ?? 0);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

const STEP: Record<string, string> = {
  add_text: "title",
  grade: "grade",
  trim_clip: "trim",
  split_at: "split",
  move_clip: "move",
  delete_clip: "delete",
  set_speed: "speed",
  zoom: "zoom",
  fade: "fade",
  set_volume: "volume",
  set_aspect: "frame",
};

const LABELS: Record<string, string> = {
  edit_add_text: "add the title",
  edit_grade: "grade",
  edit_trim_clip: "trim the clip",
  edit_split_at: "split",
  edit_move_clip: "move the clip",
  edit_delete_clip: "delete the clip",
  edit_set_speed: "set the speed",
  edit_zoom: "zoom",
  edit_fade: "add the fade",
  edit_set_volume: "set the volume",
  edit_set_aspect: "change the frame",
  command_batch: "make the edits",
  render_frame: "check the frame",
  export_video: "export",
  undo: "undo",
  apply_hook: "apply the hook",
  cut_hooks: "cut hooks",
};

const FADES: Record<string, string> = { in: "fade-in", out: "fade-out", cross_dissolve: "cross dissolve" };

export const FAILED = "Couldn't ";

export const HIDDEN = new Set(["sequence_inspect", "export_video"]);

export function activity(tool: string, args: JsonObject): string {
  switch (tool) {
    case "edit_add_text":
      return [`Added title "${args.text}"`, args.position, `${args.start_s}–${args.end_s} s`]
        .filter(Boolean)
        .join(", ");
    case "edit_grade":
      return `Graded ${Object.entries(args)
        .filter(([key]) => key !== "clip" && key !== "expected_revision")
        .map(([key, value]) => `${key} ${value}`)
        .join(", ")}`;
    case "edit_trim_clip":
      return `Trimmed clip to ${args.source_in_s ?? 0}–${args.source_out_s ?? "end"} s`;
    case "edit_split_at":
      return `Split at ${clock(args.seconds)}`;
    case "edit_move_clip":
      return "Moved a clip";
    case "edit_delete_clip":
      return "Deleted a clip";
    case "edit_set_speed":
      return `Set speed to ${args.speed}×`;
    case "edit_zoom":
      return `Zoomed to ${Number(args.zoom) / 100}×`;
    case "edit_fade":
      return `Added ${args.seconds ?? 1} s ${FADES[String(args.type)] ?? "fade"}`;
    case "edit_set_volume":
      return args.mute ? "Muted" : `Set volume to ${args.volume_percent}%`;
    case "edit_set_aspect":
      return `Changed frame to ${args.aspect}`;
    case "command_batch": {
      const steps = Array.isArray(args.steps) ? (args.steps as { tool: string }[]) : [];
      return `Made ${steps.length} edits: ${steps.map((step) => STEP[step.tool] ?? step.tool).join(", ")}`;
    }
    case "render_frame":
      return `Checked the frame at ${clock(args.seconds)}`;
    case "export":
      return "MP4 ready";
    case "undo":
      return "Undid the last change";
    case "apply_hook":
      return `Applied hook ${String(args.id).replace("hook-", "")}`;
    case "cut_hooks":
      return "Cut three hook openings";
    default:
      return tool.replaceAll("_", " ");
  }
}

export const failure = (tool: string, message: string) =>
  `${FAILED}${LABELS[tool] ?? tool.replaceAll("_", " ")}: ${message}`;
