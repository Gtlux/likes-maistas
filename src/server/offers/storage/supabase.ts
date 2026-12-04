import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import type { ImageStorage } from "./types";

type Options = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string;
};

/** Supabase Storage per S3 suderinamą sąsają; „bucket“ turi būti viešas skaitymui. */
export class SupabaseImageStorage implements ImageStorage {
  private readonly client: S3Client;

  constructor(private readonly options: Options) {
    this.client = new S3Client({
      endpoint: options.endpoint,
      region: options.region,
      forcePathStyle: true,
      credentials: { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey },
    });
  }

  async save(key: string, data: Buffer, contentType: string): Promise<string> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.options.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    return `${this.base()}/${key}`;
  }

  owns(url: string): boolean {
    return url.startsWith(`${this.base()}/`) && !url.includes("..");
  }

  private base() {
    return this.options.publicUrl.replace(/\/+$/, "");
  }
}
