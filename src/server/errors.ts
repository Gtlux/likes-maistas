/**
 * Verslo taisyklės pažeidimas. `code` – `lt.json` raktas, rodomas vartotojui;
 * `fieldErrors` – klaidos prie konkrečių formos laukų (PN3).
 */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly fieldErrors?: Record<string, string>,
  ) {
    super(code);
    this.name = "DomainError";
  }

  static field(field: string, code: string) {
    return new DomainError(code, { [field]: code });
  }
}

export type ActionResult<T = undefined> =
  { ok: true; data?: T; message?: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };
