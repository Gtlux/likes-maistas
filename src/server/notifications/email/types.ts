export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

/** El. pašto paslaugos sąsaja. Realizacijos: Resend, Brevo ir netikra (EMAIL_PROVIDER). */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}
