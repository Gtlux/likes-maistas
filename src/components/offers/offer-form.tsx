"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";

import { Field } from "@/components/forms/field";
import { useServerForm } from "@/components/forms/use-server-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { localInputToDate } from "@/lib/format";
import { notify } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  ALLERGENS,
  PHOTO_INPUT_MAX_BYTES,
  PHOTO_TYPES,
  offerSchema,
  type Allergen,
  type OfferInput,
} from "@/lib/validation/offers";
import { createOfferAction, updateOfferAction, uploadOfferPhotoAction } from "@/server/offers/actions";
import { OfferCard } from "./offer-card";

export type OfferFormValues = {
  title: string;
  description: string;
  allergens: Allergen[];
  quantity: string;
  originalPrice: string;
  discountPrice: string;
  pickupStart: string;
  pickupEnd: string;
  photoUrl: string;
};

export const EMPTY_OFFER: OfferFormValues = {
  title: "",
  description: "",
  allergens: [],
  quantity: "",
  originalPrice: "",
  discountPrice: "",
  pickupStart: "",
  pickupEnd: "",
  photoUrl: "",
};

const toNumber = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/**
 * R15–R16: pasiūlymo skelbimo ir redagavimo forma su peržiūra, kaip matys klientai (maketas wf6).
 * `reserved > 0` – kainos ir atsiėmimo laikas užrakinti.
 */
export function OfferForm({
  offerId,
  initial,
  restaurantName,
  reserved = 0,
}: {
  offerId?: number;
  initial: OfferFormValues;
  restaurantName: string;
  reserved?: number;
}) {
  const t = useTranslations("offers");
  const tAll = useTranslations("allergens");
  const router = useRouter();
  const [now] = useState(() => new Date());
  // raw: serveriui siunčiamos formos eilutės, o ne transformuotos reikšmės (serveris tikrina iš naujo, PR6)
  const form = useForm<OfferFormValues>({
    resolver: zodResolver(offerSchema(now), undefined, { raw: true }),
    defaultValues: initial,
  });
  const { submit, pending } = useServerForm(
    form,
    (values: OfferInput) => (offerId ? updateOfferAction(offerId, values) : createOfferAction(values)),
    () => {
      router.push("/restoranas/pasiulymai");
      router.refresh();
    },
  );
  const errors = form.formState.errors;
  const locked = reserved > 0;
  const values = form.watch();

  function toggleAllergen(a: Allergen) {
    const current = form.getValues("allergens");
    let next: Allergen[];
    if (current.includes(a)) next = current.filter((x) => x !== a);
    else if (a === "NONE") next = ["NONE"];
    else next = [...current.filter((x) => x !== "NONE"), a];
    form.setValue("allergens", next, { shouldValidate: form.formState.isSubmitted, shouldDirty: true });
  }

  const start = localInputToDate(values.pickupStart);
  const end = localInputToDate(values.pickupEnd);

  return (
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <div className="grid content-start gap-4">
        <Field id="title" label={`${t("title")} *`} error={errors.title?.message}>
          <Input placeholder={t("titlePlaceholder")} maxLength={120} {...form.register("title")} />
        </Field>
        <Field id="description" label={`${t("description")} *`} error={errors.description?.message}>
          <Textarea
            rows={3}
            placeholder={t("descriptionPlaceholder")}
            maxLength={1000}
            {...form.register("description")}
          />
        </Field>
        <fieldset className="grid gap-2" aria-describedby="allergens-hint allergens-klaida">
          <legend className="mb-1.5 text-sm leading-none font-medium">{t("allergens")} *</legend>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((a) => {
              const selected = values.allergens.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleAllergen(a)}
                  className={cn(
                    "focus-visible:ring-ring rounded-full border px-3 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    selected ? "bg-primary text-primary-foreground border-primary" : "bg-muted hover:bg-accent",
                  )}
                >
                  {tAll(a)}
                </button>
              );
            })}
          </div>
          <p id="allergens-hint" className="text-muted-foreground text-xs">
            {t("allergensHint")}
          </p>
          {errors.allergens && (
            <p id="allergens-klaida" className="text-destructive text-sm" role="alert">
              <ErrorText code={errors.allergens.message ?? errors.allergens.root?.message} />
            </p>
          )}
        </fieldset>
        {locked && (
          <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {t("reservedInfo", { count: reserved })}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="quantity" label={`${t("quantity")} *`} error={errors.quantity?.message}>
            <Input inputMode="numeric" placeholder="10" {...form.register("quantity")} />
          </Field>
          <Field id="originalPrice" label={`${t("originalPrice")} *`} error={errors.originalPrice?.message}>
            <Input inputMode="decimal" placeholder="8,00" readOnly={locked} {...form.register("originalPrice")} />
          </Field>
          <Field id="discountPrice" label={`${t("discountPrice")} *`} error={errors.discountPrice?.message}>
            <Input inputMode="decimal" placeholder="3,50" readOnly={locked} {...form.register("discountPrice")} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="pickupStart" label={`${t("pickupStart")} *`} error={errors.pickupStart?.message}>
            <Input type="datetime-local" readOnly={locked} {...form.register("pickupStart")} />
          </Field>
          <Field id="pickupEnd" label={`${t("pickupEnd")} *`} error={errors.pickupEnd?.message}>
            <Input type="datetime-local" readOnly={locked} {...form.register("pickupEnd")} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Button type="submit" disabled={pending}>
            {offerId ? t("save") : t("publish")}
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/restoranas/pasiulymai">{t("cancel")}</Link>
          </Button>
        </div>
      </div>

      <div className="grid content-start gap-4">
        <PhotoUpload
          url={values.photoUrl}
          error={errors.photoUrl?.message}
          onChange={(url) => form.setValue("photoUrl", url, { shouldDirty: true })}
        />
        <div className="grid gap-1.5">
          <p className="text-sm font-medium">{t("preview")}</p>
          <div data-testid="offer-preview">
            <OfferCard
              offer={{
                title: values.title,
                restaurantName,
                photoUrl: values.photoUrl || null,
                pickupStart: start,
                pickupEnd: start && end && end > start ? end : null,
                originalPrice: toNumber(values.originalPrice),
                discountPrice: toNumber(values.discountPrice),
                remainingQuantity: Math.max(0, Math.trunc(toNumber(values.quantity)) - reserved),
              }}
            />
          </div>
        </div>
        <p className="text-muted-foreground text-sm">{t("requiredHint")}</p>
      </div>
    </form>
  );
}

function ErrorText({ code }: { code?: string }) {
  const t = useTranslations();
  if (!code) return null;
  return <>{t.has(code) ? t(code) : code}</>;
}

/** Nuotraukos įkėlimas: failas tikrinamas naršyklėje, sumažinamas serveryje (≤ 1 MB, TS13). */
function PhotoUpload({ url, error, onChange }: { url: string; error?: string; onChange: (url: string) => void }) {
  const t = useTranslations("offers");
  const tAll = useTranslations();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, startUpload] = useTransition();
  const [localError, setLocalError] = useState<string>();

  function upload(file: File | undefined) {
    if (!file) return;
    setLocalError(undefined);
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return setLocalError("offers.photoType");
    if (file.size > PHOTO_INPUT_MAX_BYTES) return setLocalError("offers.photoTooLarge");
    const data = new FormData();
    data.set("photo", file);
    startUpload(async () => {
      const r = await uploadOfferPhotoAction(data);
      if (r.ok && r.data) onChange(r.data.url);
      else if (!r.ok) notify.error(tAll.has(r.error ?? "") ? tAll(r.error!) : tAll("errors.unexpected"));
      if (inputRef.current) inputRef.current.value = "";
    });
  }

  const shownError = localError ?? error;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="photo">{t("photo")}</Label>
      <label
        htmlFor="photo"
        className={cn(
          "border-muted-foreground/50 hover:bg-accent/40 relative flex aspect-[4/3] cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed text-center",
          uploading && "opacity-60",
        )}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(e.dataTransfer.files[0]);
        }}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={t("photo")} className="h-full w-full object-cover" />
        ) : (
          <span className="text-muted-foreground px-4 text-sm whitespace-pre-line">
            {uploading ? t("photoUploading") : t("photoHint")}
          </span>
        )}
      </label>
      <input
        ref={inputRef}
        id="photo"
        type="file"
        accept={PHOTO_TYPES.join(",")}
        className="sr-only"
        disabled={uploading}
        aria-invalid={shownError ? true : undefined}
        onChange={(e) => upload(e.target.files?.[0])}
      />
      {url && (
        <div className="flex gap-3 text-sm">
          <button type="button" className="underline" onClick={() => inputRef.current?.click()}>
            {t("photoChange")}
          </button>
          <button type="button" className="underline" onClick={() => onChange("")}>
            {t("photoRemove")}
          </button>
        </div>
      )}
      {shownError && (
        <p className="text-destructive text-sm" role="alert">
          {tAll.has(shownError) ? tAll(shownError) : shownError}
        </p>
      )}
    </div>
  );
}
