import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { BlockUserButton } from "@/components/admin/admin-actions";
import { AdminSearchForm } from "@/components/admin/search-form";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isDeletedAccount, listUsersForAdmin, USER_FILTERS, type UserFilter } from "@/server/users/service";
import { requireUser } from "@/server/users/session";

export const dynamic = "force-dynamic";

function href(filter: UserFilter, query: string) {
  const p = new URLSearchParams();
  if (filter !== "visi") p.set("rodyti", filter);
  if (query) p.set("q", query);
  return `/admin/vartotojai${p.size ? `?${p}` : ""}`;
}

/** Vartotojai (maketas wf12, R8): paieška, filtrai, blokavimas ir atblokavimas. */
export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; rodyti?: string }>;
}) {
  const admin = await requireUser("ADMIN");
  const search = await searchParams;
  const query = search.q ?? "";
  const filter = (USER_FILTERS as readonly string[]).includes(search.rodyti ?? "")
    ? (search.rodyti as UserFilter)
    : "visi";
  const users = await listUsersForAdmin(admin, query, filter);
  const t = await getTranslations("adminUsers");
  const tStatus = await getTranslations("status.user");

  return (
    <section className="grid gap-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <AdminSearchForm
          action="/admin/vartotojai"
          query={query}
          label={t("search")}
          button={t("searchButton")}
          hidden={filter !== "visi" ? { rodyti: filter } : {}}
        />
        <nav aria-label={t("filterLabel")} className="flex flex-wrap gap-2">
          {USER_FILTERS.map((f) => (
            <Link
              key={f}
              href={href(f, query)}
              aria-current={f === filter ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-sm",
                f === filter ? "bg-primary text-primary-foreground border-primary" : "bg-muted hover:bg-accent",
              )}
            >
              {t(`filters.${f}`)}
            </Link>
          ))}
        </nav>
      </div>
      {users.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[48rem] text-sm" data-testid="admin-users">
            <thead className="bg-muted text-left">
              <tr>
                {(["name", "email", "role", "created", "status", "actions"] as const).map((c) => (
                  <th key={c} scope="col" className="px-3 py-2 font-semibold">
                    {t(`columns.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const deleted = isDeletedAccount(u);
                const canChange = !deleted && u.role !== "ADMIN" && (u.status === "ACTIVE" || u.status === "BLOCKED");
                return (
                  <tr key={u.id} className="border-t">
                    <td className="px-3 py-2 font-medium">{u.name}</td>
                    <td className="px-3 py-2 break-all">{deleted ? "–" : u.email}</td>
                    <td className="px-3 py-2">{t(`roles.${u.role}`)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDate(u.createdAt)}</td>
                    <td className="px-3 py-2">
                      <Badge variant={u.status === "BLOCKED" ? "destructive" : "outline"}>
                        {deleted ? t("deleted") : tStatus(u.status)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      {canChange ? (
                        <BlockUserButton userId={u.id} name={u.name} blocked={u.status === "BLOCKED"} />
                      ) : (
                        "–"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
