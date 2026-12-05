import type { EmailMessage, EmailSender } from "./types";

/** Išskaido `Vardas <adresas@pvz.lt>` į vardą ir adresą (Brevo siuntėjas nurodomas atskirai). */
export function parseFrom(from: string): { name?: string; email: string } {
  const m = /^\s*(.*?)\s*<\s*([^<>\s]+)\s*>\s*$/.exec(from);
  if (!m) return { email: from.trim() };
  return m[1] ? { name: m[1].replace(/^"(.*)"$/, "$1"), email: m[2] } : { email: m[2] };
}

/**
 * Brevo API (https://developers.brevo.com/reference/sendtransacemail). Siunčiama per HTTPS, nes
 * Render Free blokuoja SMTP prievadus; siuntėjui užtenka patvirtinto el. pašto adreso, domeno nereikia (S120).
 */
export class BrevoEmailSender implements EmailSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": this.apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sender: parseFrom(this.from),
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }),
    });
    if (!res.ok) {
      throw new Error(`Brevo klaida ${res.status}: ${await res.text()}`);
    }
  }
}
