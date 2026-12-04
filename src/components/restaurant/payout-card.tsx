"use client";

import { useEffect, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { notify } from "@/lib/toast";
import { startPayoutOnboardingAction } from "@/server/restaurants/actions";

const RESULTS = ["linked", "incomplete", "invalid", "pakartoti"] as const;

/** R13: išmokų sąskaita – „Susieti Stripe paskyrą“ (maketas wf11). */
export function PayoutCard({
  accountId,
  disabled,
  stripeResult,
}: {
  accountId: string | null;
  disabled: boolean;
  stripeResult?: string;
}) {
  const t = useTranslations();
  const tp = useTranslations("restaurantDetails.payout");
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();

  useEffect(() => {
    const r = RESULTS.find((x) => x === stripeResult);
    if (!r) return;
    if (r === "linked") notify.success(tp(`result.${r}`));
    else notify.error(tp(`result.${r}`));
    router.replace(pathname);
  }, [stripeResult, tp, router, pathname]);

  function connect() {
    start(async () => {
      const r = await startPayoutOnboardingAction();
      if (r && !r.ok) notify.error(t(r.error ?? "errors.unexpected"));
    });
  }

  return (
    <div className="grid content-start gap-4">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{tp("title")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="payoutAccountId">{tp("accountId")}</Label>
            <Input id="payoutAccountId" readOnly value={accountId ?? ""} placeholder="acct_…" />
          </div>
          <p className="flex items-center gap-2 text-sm">
            {tp("status")}:{" "}
            <Badge variant={accountId ? "default" : "outline"}>{accountId ? tp("linked") : tp("notLinked")}</Badge>
          </p>
          <Button
            type="button"
            variant={accountId ? "outline" : "default"}
            onClick={connect}
            disabled={disabled || pending}
          >
            {accountId ? tp("reconnect") : tp("connect")}
          </Button>
          <p className="text-muted-foreground text-sm">{tp("info")}</p>
        </CardContent>
      </Card>
      {!accountId && (
        <p role="note" className="rounded-lg border border-dashed p-4 text-sm font-medium">
          {tp("warning")}
        </p>
      )}
    </div>
  );
}
