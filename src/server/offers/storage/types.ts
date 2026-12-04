/** Nuotraukų saugykla (PP2): Supabase Storage (S3 sąsaja) arba vietinis katalogas. */
export interface ImageStorage {
  /** Išsaugo failą ir grąžina viešą URL. */
  save(key: string, data: Buffer, contentType: string): Promise<string>;
  /** Ar URL nurodo į šią saugyklą (kad pasiūlyme nebūtų svetimų adresų). */
  owns(url: string): boolean;
}
