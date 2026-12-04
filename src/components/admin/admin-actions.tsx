"use client";

import { useTranslations } from "next-intl";

import { removeOfferAction, setUserBlockedAction } from "@/server/admin/actions";
import { ReasonDialog } from "./reason-dialog";

/** R17: pasiūlymo pašalinimas (wf10). */
export function RemoveOfferButton({
  offerId,
  title,
  paid,
  pendingPayment,
}: {
  offerId: number;
  title: string;
  paid: number;
  pendingPayment: number;
}) {
  const t = useTranslations("adminOffers");
  const impact = paid + pendingPayment > 0 ? t("removeImpact", { paid, pending: pendingPayment }) : t("removeNoImpact");
  return (
    <ReasonDialog
      id={`pasiulymas-${offerId}`}
      destructive
      action={(values) => removeOfferAction(offerId, values)}
      texts={{
        trigger: t("remove"),
        title: t("removeTitle", { title }),
        description: `${impact} ${t("removeFinal")}`,
        reason: t("reason"),
        placeholder: t("reasonPlaceholder"),
        confirm: t("confirm"),
        keep: t("keep"),
      }}
    />
  );
}

/** R8: blokavimas ir atblokavimas (wf12). */
export function BlockUserButton({ userId, name, blocked }: { userId: number; name: string; blocked: boolean }) {
  const t = useTranslations("adminUsers");
  const block = !blocked;
  return (
    <ReasonDialog
      id={`vartotojas-${userId}`}
      destructive={block}
      action={(values) => setUserBlockedAction(userId, block, values)}
      texts={{
        trigger: block ? t("block") : t("unblock"),
        title: block ? t("blockTitle", { name }) : t("unblockTitle", { name }),
        description: block ? t("blockText") : t("unblockText"),
        reason: block ? t("blockReason") : t("unblockReason"),
        placeholder: block ? t("blockPlaceholder") : t("unblockPlaceholder"),
        confirm: block ? t("block") : t("unblock"),
        keep: t("keep"),
      }}
    />
  );
}
