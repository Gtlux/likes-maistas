"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";

import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notify } from "@/lib/toast";
import { pickupCodeSchema } from "@/lib/validation/reservations";
import { checkPickupCodeAction, confirmPickupAction, type PickupView } from "@/server/reservations/actions";

/** R25 kodo patikrinimas (wf7): „Patikrinti“ → rezervacijos duomenys → „Patvirtinti išdavimą“. */
export function PickupCheck() {
  const t = useTranslations("pickupCheck");
  const tAll = useTranslations();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [found, setFound] = useState<PickupView | null>(null);
  const [pending, start] = useTransition();

  const message = (key?: string) => (key && tAll.has(key) ? tAll(key) : tAll("errors.unexpected"));

  function check(e: React.FormEvent) {
    e.preventDefault();
    setFound(null);
    // PR6: tas pats tikrinimas ir naršyklėje
    const parsed = pickupCodeSchema.safeParse({ code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    start(async () => {
      const result = await checkPickupCodeAction(parsed.data.code);
      if (!result.ok) setError(result.fieldErrors?.code ?? result.error ?? "errors.unexpected");
      else if (result.data) {
        setError(undefined);
        setFound(result.data);
      }
    });
  }

  function confirm() {
    if (!found) return;
    start(async () => {
      const result = await confirmPickupAction(found.id);
      if (result.ok) {
        notify.success(message(result.message));
        setFound(null);
        setCode("");
        inputRef.current?.focus();
      } else {
        setFound(null);
        setError(result.fieldErrors?.code ?? result.error);
      }
      router.refresh();
    });
  }

  const rows: [string, string | number][] = found
    ? [
        [t("client"), found.clientName],
        [t("phone"), found.clientPhone],
        [t("offer"), found.offerTitle],
        [t("quantity"), found.quantity],
        [t("paid"), found.amount],
        [t("pickupTime"), found.pickupTime],
      ]
    : [];

  return (
    <div className="grid gap-6">
      <form onSubmit={check} noValidate className="grid gap-3">
        <Field id="atsiemimo-kodas" label={t("label")} error={error}>
          <Input
            ref={inputRef}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setFound(null);
            }}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={8}
            placeholder="K7P2QX"
            className="h-16 max-w-xs text-center font-mono text-3xl font-bold tracking-[0.3em] uppercase md:text-3xl"
          />
        </Field>
        <Button type="submit" size="lg" className="w-full sm:w-60" disabled={pending}>
          {t("check")}
        </Button>
      </form>

      {found && (
        <section
          aria-labelledby="kodas-galioja"
          className="grid gap-4 rounded-xl border-2 p-4"
          data-testid="pickup-result"
        >
          <h2 id="kodas-galioja" className="flex items-center gap-2 text-xl font-bold">
            <Check className="size-6 text-green-700" aria-hidden />
            {t("valid")}
          </h2>
          <dl className="divide-y rounded-lg border text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-2 gap-2 px-3 py-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <Button type="button" size="lg" onClick={confirm} disabled={pending}>
            {t("confirm")}
          </Button>
        </section>
      )}
      <p className="text-muted-foreground text-sm">{t("hint")}</p>
    </div>
  );
}
