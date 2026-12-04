import "server-only";

import path from "node:path";

import { getConfig } from "@/lib/config";
import { LocalImageStorage } from "./local";
import { SupabaseImageStorage } from "./supabase";
import type { ImageStorage } from "./types";

let instance: ImageStorage | undefined;

export function localUploadDir(): string {
  return path.resolve(getConfig().LOCAL_UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));
}

/** Saugykla pagal `IMAGE_STORAGE`. */
export function getImageStorage(): ImageStorage {
  if (instance) return instance;
  const c = getConfig();
  instance =
    c.IMAGE_STORAGE === "supabase"
      ? new SupabaseImageStorage({
          endpoint: c.S3_ENDPOINT!,
          region: c.S3_REGION,
          bucket: c.S3_BUCKET,
          accessKeyId: c.S3_ACCESS_KEY_ID!,
          secretAccessKey: c.S3_SECRET_ACCESS_KEY!,
          publicUrl: c.S3_PUBLIC_URL!,
        })
      : new LocalImageStorage(localUploadDir());
  return instance;
}

/** Testams. */
export function setImageStorage(storage: ImageStorage | undefined) {
  instance = storage;
}

export type { ImageStorage };
