import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { ImageStorage } from "./types";

export const LOCAL_PHOTO_PREFIX = "/api/nuotraukos/";

/** Vietinis katalogas – kūrimui, testams ir demonstracijai. Failai pateikiami per `/api/nuotraukos/…`. */
export class LocalImageStorage implements ImageStorage {
  constructor(private readonly dir: string) {}

  async save(key: string, data: Buffer): Promise<string> {
    const file = this.resolve(key);
    if (!file) throw new Error(`Neteisingas raktas: ${key}`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
    return LOCAL_PHOTO_PREFIX + key;
  }

  owns(url: string): boolean {
    return url.startsWith(LOCAL_PHOTO_PREFIX) && this.resolve(url.slice(LOCAL_PHOTO_PREFIX.length)) !== null;
  }

  /** Kelias kataloge; `null`, jei raktas bando išeiti už katalogo ribų. */
  resolve(key: string): string | null {
    if (!/^[a-z0-9/_-]+\.webp$/i.test(key) || key.includes("..")) return null;
    const root = path.resolve(this.dir);
    const file = path.resolve(root, key);
    return file.startsWith(root + path.sep) ? file : null;
  }
}
