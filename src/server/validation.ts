import type { z } from "zod";

import { fieldErrorsOf } from "@/lib/validation/users";
import { DomainError } from "@/server/errors";

/** Serverio validacija (PR6): klaidos grąžinamos prie laukų. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw new DomainError("errors.validation", fieldErrorsOf(r.error));
  return r.data;
}
