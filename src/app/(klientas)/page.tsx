import { getTranslations } from "next-intl/server";

import { SearchFilters } from "@/components/search/search-filters";
import { SearchResults } from "@/components/search/search-results";
import { parseSearchParams, searchQuery, type RawSearchParams } from "@/lib/search-params";
import { searchOffers } from "@/server/offers/service";

export const dynamic = "force-dynamic";

/** R19: pasiūlymų paieška – sąrašas ir žemėlapis (maketas wfk2). Matoma ir svečiams. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = parseSearchParams(await searchParams);
  const result = await searchOffers(params);
  const t = await getTranslations("search");
  const query = searchQuery(params);
  return (
    <section className="grid gap-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <SearchFilters params={params} />
      {(result.addressNotFound || result.source === "default") && (
        <p role="status" className="text-muted-foreground text-sm">
          {result.addressNotFound ? t("addressNotFound") : t("defaultLocation")}
        </p>
      )}
      <SearchResults
        center={result.center}
        items={result.items.map((i) => ({ ...i, href: `/pasiulymai/${i.id}${query ? `?${query}` : ""}` }))}
      />
    </section>
  );
}
