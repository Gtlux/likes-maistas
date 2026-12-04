import { timingSafeEqual } from "node:crypto";

import { getConfig } from "@/lib/config";
import { runTick } from "@/server/cron";

export const dynamic = "force-dynamic";

/** Slapto rakto palyginimas pastoviu laiku (SR7). */
function authorized(header: string | null): boolean {
  const expected = Buffer.from(`Bearer ${getConfig().CRON_SECRET}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** R34: laiko užduotys. Kviečiama kas minutę (cron-job.org) su `Authorization: Bearer $CRON_SECRET`. */
export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return Response.json({ error: "Neautorizuota" }, { status: 401 });
  }
  const steps = await runTick();
  return Response.json({ ok: true, steps });
}
