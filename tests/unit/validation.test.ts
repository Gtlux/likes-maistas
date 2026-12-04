import { describe, expect, it } from "vitest";

import { accountUpdateSchema, clientRegistrationSchema, fieldErrorsOf } from "@/lib/validation/users";
import { escapeHtml } from "@/server/notifications/templates";

const valid = {
  name: "Jonas",
  email: "jonas@pastas.lt",
  phone: "+370 612 34567",
  password: "Slaptas123",
  passwordConfirm: "Slaptas123",
  consent: true,
};

function errors(input: unknown) {
  const r = clientRegistrationSchema.safeParse(input);
  return r.success ? {} : fieldErrorsOf(r.error);
}

describe("TS02 registracijos formos validacija", () => {
  it("teisingi duomenys", () => {
    expect(errors(valid)).toEqual({});
  });
  it("el. paštas normalizuojamas", () => {
    expect(clientRegistrationSchema.parse({ ...valid, email: "  Jonas@Pastas.LT " }).email).toBe("jonas@pastas.lt");
  });
  it("klaidos prie laukų", () => {
    expect(
      errors({
        ...valid,
        name: "J",
        email: "ne-pastas",
        phone: "abc",
        password: "1234567",
        passwordConfirm: "x",
        consent: false,
      }),
    ).toEqual({
      name: "validation.nameMin",
      email: "validation.email",
      phone: "validation.phone",
      password: "validation.passwordMin",
      passwordConfirm: "validation.passwordMismatch",
      consent: "validation.consent",
    });
  });
  it("tuščias el. paštas – privalomas laukas", () => {
    expect(errors({ ...valid, email: "" }).email).toBe("validation.required");
  });
});

describe("paskyros keitimo validacija", () => {
  it("naujas slaptažodis be dabartinio – klaida", () => {
    const r = accountUpdateSchema.safeParse({ ...valid, phone: "", currentPassword: "", newPassword: "Naujas1234" });
    expect(r.success ? {} : fieldErrorsOf(r.error)).toEqual({ currentPassword: "validation.currentPasswordRequired" });
  });
  it("tuščias naujas slaptažodis leidžiamas (nekeičiamas)", () => {
    expect(accountUpdateSchema.safeParse({ ...valid, currentPassword: "", newPassword: "" }).success).toBe(true);
  });
});

describe("el. laiškų saugumas", () => {
  it("vartotojo tekstas HTML laiške pakeičiamas", () => {
    expect(escapeHtml("<script>\"&'")).toBe("&lt;script&gt;&quot;&amp;&#39;");
  });
});
