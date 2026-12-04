"use client";

import { useTransition } from "react";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { useTranslations } from "next-intl";

import { notify } from "@/lib/toast";
import type { ActionResult } from "@/server/errors";

/**
 * Sujungia react-hook-form (naršyklės validacija) su serverio veiksmu (serverio validacija, PR6):
 * serverio klaidos rodomos prie laukų, bendros – pranešimu.
 */
export function useServerForm<T extends FieldValues, R>(
  form: UseFormReturn<T>,
  action: (values: T) => Promise<ActionResult<R> | undefined | void>,
  onSuccess?: (result: Extract<ActionResult<R>, { ok: true }>) => void,
) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const tr = (key: string) => (t.has(key) ? t(key) : key);

  const submit = form.handleSubmit(
    (values) =>
      new Promise<void>((resolve) =>
        startTransition(async () => {
          const result = await action(values);
          resolve();
          if (!result) return;
          if (result.ok) {
            if (result.message) notify.success(tr(result.message));
            onSuccess?.(result);
            return;
          }
          const fieldErrors = Object.entries(result.fieldErrors ?? {});
          for (const [field, key] of fieldErrors) {
            form.setError(field as Path<T>, { type: "server", message: key });
          }
          // Klaidos prie laukų rodomos šalia jų (PN3), bendra klaida – pranešimu (PN4).
          if (fieldErrors.length === 0) notify.error(tr(result.error ?? "errors.unexpected"));
        }),
      ),
  );

  return { submit, pending };
}
