import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

/** „8,00 € 3,50 € [Liko: 4]“ (maketai wfk2, wfk3). */
export function PriceTag({
  originalPrice,
  discountPrice,
  remaining,
  size = "md",
}: {
  originalPrice: number;
  discountPrice: number;
  remaining?: number;
  size?: "md" | "lg";
}) {
  const t = useTranslations("offerCard");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground line-through">
        <span className="sr-only">{t("originalPrice")}: </span>
        {formatPrice(originalPrice)}
      </span>
      <span className={cn("font-bold", size === "lg" ? "text-3xl" : "text-lg")}>
        <span className="sr-only">{t("price")}: </span>
        {formatPrice(discountPrice)}
      </span>
      {remaining !== undefined && (
        <Badge variant="outline" className="border-foreground/40">
          {t("left", { count: remaining })}
        </Badge>
      )}
    </div>
  );
}
