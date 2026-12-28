import type { Dataset, Settings } from "../types";
export type Collection = "trades" | "strategies" | "psych" | "alerts";
export interface Repository {
  load(): Promise<Dataset>;
  put<C extends Collection>(c: C, record: Dataset[C][number]): Promise<void>;
  remove(c: Collection, id: string): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  saveImage(file: Blob): Promise<string>;
  imageUrl(ref: string): Promise<string | null>;
  removeImage(ref: string): Promise<void>;
}
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export function assertImage(f: Blob) {
  if (!IMAGE_TYPES.includes(f.type)) throw new Error("Screenshots must be PNG, JPEG, WebP or GIF.");
  if (f.size > MAX_IMAGE_BYTES) throw new Error("Screenshot is larger than 5 MB.");
}
