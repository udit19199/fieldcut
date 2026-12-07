import type { GalleryItem } from "@/lib/contract";

export const GALLERY = "/samples/gallery.json";

let items: Promise<GalleryItem[]> | null = null;

export async function galleryItems(): Promise<GalleryItem[]> {
  items ??= fetch(GALLERY)
    .then((response): Promise<GalleryItem[]> | GalleryItem[] => (response.ok ? response.json() : []))
    .catch(() => []);
  return await items;
}
