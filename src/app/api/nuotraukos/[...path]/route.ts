import { readFile } from "node:fs/promises";

import { getConfig } from "@/lib/config";
import { localUploadDir } from "@/server/offers/storage";
import { LocalImageStorage } from "@/server/offers/storage/local";

/** Vietinės saugyklos nuotraukos (IMAGE_STORAGE=local). Supabase atveju nuotraukos pateikiamos tiesiogiai. */
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (getConfig().IMAGE_STORAGE !== "local") return new Response(null, { status: 404 });
  const { path } = await params;
  const file = new LocalImageStorage(localUploadDir()).resolve(path.join("/"));
  if (!file) return new Response(null, { status: 404 });
  try {
    const data = await readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
