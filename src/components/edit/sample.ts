import type { Clip, GalleryItem } from "@/lib/contract";
import { clipFromFile } from "@/lib/library";

export const SAMPLE_NAME = "car-fragrance";

export async function sampleClip(name: string): Promise<Clip> {
  const response = await fetch(`/samples/${encodeURIComponent(name)}.mp4`);
  if (!response.ok) {
    throw new Error("The sample ad could not be loaded.");
  }
  const file = new File([await response.blob()], `${name}.mp4`, { type: "video/mp4" });
  return { ...(await clipFromFile(file, "sample")), id: name };
}

export async function galleryEdit(id: string): Promise<{ clip: Clip; instruction: string }> {
  const items: GalleryItem[] = await (await fetch("/samples/gallery.json")).json();
  const item = items.find((entry) => entry.id === id && entry.kind === "edit");
  if (!item?.before) {
    throw new Error("That gallery edit is no longer in the gallery.");
  }
  const response = await fetch(item.before);
  if (!response.ok) {
    throw new Error("The source clip of that gallery edit could not be loaded.");
  }
  const name = item.before.split("/").pop() ?? `${item.id}.mp4`;
  const file = new File([await response.blob()], name, { type: "video/mp4" });
  return {
    clip: { ...(await clipFromFile(file, "upload")), id: `gallery-${item.id}` },
    instruction: item.prompt,
  };
}
