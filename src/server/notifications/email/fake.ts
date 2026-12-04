import { prisma } from "@/lib/db";
import type { EmailMessage, EmailSender } from "./types";

/** Laiškai įrašomi į lentelę `bandomieji_laiškai` ir išvedami į konsolę (kūrimui ir testams). */
export class FakeEmailSender implements EmailSender {
  async send(message: EmailMessage): Promise<void> {
    await prisma.testEmail.create({ data: message });
    if (process.env.NODE_ENV !== "test") {
      console.info(`[el. paštas] → ${message.to}: ${message.subject}\n${message.text}`);
    }
  }
}
