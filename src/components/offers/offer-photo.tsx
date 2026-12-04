import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/** Pasiūlymo nuotrauka arba vietos rezervavimo laukas (maketuose – perbrauktas stačiakampis). */
export function OfferPhoto({ url, alt, className }: { url: string | null; alt: string; className?: string }) {
  const t = useTranslations("offerCard");
  if (!url) {
    return (
      <div
        className={cn("bg-muted text-muted-foreground flex items-center justify-center text-center text-xs", className)}
        role="img"
        aria-label={t("noPhoto")}
      >
        <svg viewBox="0 0 40 30" className="h-1/2 w-1/2 opacity-40" aria-hidden>
          <rect x="1" y="1" width="38" height="28" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M1 1 L39 29 M39 1 L1 29" stroke="currentColor" strokeWidth="1" />
        </svg>
      </div>
    );
  }
  // Nuotraukos jau sumažintos įkeliant (≤ 1 MB), todėl naudojamas paprastas <img>.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading="lazy" className={cn("bg-muted object-cover", className)} />;
}
