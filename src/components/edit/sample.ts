import type { Clip } from "@/lib/contract";
import { clipFromFile } from "@/lib/library";

export const SAMPLE_NAME = "car-fragrance";

export async function sampleClip(name: string): Promise<Clip> {
  const response = await fetch(`/samples/${encodeURIComponent(name)}.mp4`);
  if (!response.ok) throw new Error("The sample ad could not be loaded.");
  const file = new File([await response.blob()], `${name}.mp4`, { type: "video/mp4" });
  return { ...(await clipFromFile(file, "sample")), id: name };
}
