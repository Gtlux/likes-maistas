import { getConfig } from "@/lib/config";
import { FakeEmailSender } from "./fake";
import { ResendEmailSender } from "./resend";
import type { EmailSender } from "./types";

export type { EmailMessage, EmailSender } from "./types";

let sender: EmailSender | undefined;

export function getEmailSender(): EmailSender {
  if (!sender) {
    const c = getConfig();
    sender =
      c.EMAIL_PROVIDER === "resend" ? new ResendEmailSender(c.RESEND_API_KEY!, c.EMAIL_FROM) : new FakeEmailSender();
  }
  return sender;
}

/** Testams: pakeisti el. pašto paslaugą (pvz. imituoti klaidą). */
export function setEmailSender(s: EmailSender | undefined) {
  sender = s;
}
