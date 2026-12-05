import { getConfig } from "@/lib/config";
import { getStripe } from "@/lib/stripe";

export type PayoutAccountInfo = { id: string; restaurantId: number | null; detailsSubmitted: boolean };

/**
 * Restoranų išmokų sąskaitos (R13): Stripe Connect Express paskyros sukūrimas ir onboarding.
 */
export interface PayoutAccounts {
  createAccount(input: { restaurantId: number; email: string; country: string }): Promise<string>;
  /** Nuoroda, į kurią nukreipiamas restoranas užpildyti duomenų. */
  onboardingLink(accountId: string, returnUrl: string, refreshUrl: string): Promise<string>;
  getAccount(accountId: string): Promise<PayoutAccountInfo | null>;
}

/**
 * Stripe Accounts v2 (S121): naujoms Connect platformoms v1 `accounts.create` nebeleidžiamas.
 * Paskyra – „recipient“ konfigūracija (atskiri mokėjimai ir pervedimai), Express skydelis.
 */
export class StripePayoutAccounts implements PayoutAccounts {
  async createAccount(input: { restaurantId: number; email: string; country: string }) {
    const account = await getStripe().v2.core.accounts.create({
      contact_email: input.email,
      dashboard: "express",
      identity: { country: input.country.toLowerCase() },
      configuration: {
        recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
      },
      defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
      metadata: { restaurantId: String(input.restaurantId) },
    });
    return account.id;
  }

  async onboardingLink(accountId: string, returnUrl: string, refreshUrl: string) {
    const link = await getStripe().v2.core.accountLinks.create({
      account: accountId,
      use_case: {
        type: "account_onboarding",
        account_onboarding: { return_url: returnUrl, refresh_url: refreshUrl },
      },
    });
    return link.url;
  }

  async getAccount(accountId: string) {
    try {
      const a = await getStripe().v2.core.accounts.retrieve(accountId, { include: ["requirements"] });
      const rid = Number(a.metadata?.restaurantId);
      // Duomenys pateikti, kai neliko vartotojo laukiančių dabar privalomų reikalavimų.
      const missing = (a.requirements?.entries ?? []).some(
        (e) => e.awaiting_action_from === "user" && e.minimum_deadline.status !== "eventually_due",
      );
      return { id: a.id, restaurantId: Number.isInteger(rid) ? rid : null, detailsSubmitted: !missing };
    } catch {
      return null;
    }
  }
}

/**
 * Netikra realizacija: paskyros ID `acct_fake_<restoranas>_<atsitiktinis>`, onboarding iškart
 * grąžina į programą (lyg duomenys būtų užpildyti).
 */
export class FakePayoutAccounts implements PayoutAccounts {
  async createAccount(input: { restaurantId: number }) {
    return `acct_fake_${input.restaurantId}_${Math.random().toString(36).slice(2, 10)}`;
  }

  async onboardingLink(accountId: string, returnUrl: string) {
    return returnUrl;
  }

  async getAccount(accountId: string) {
    const m = accountId.match(/^acct_fake_(\d+)_[a-z0-9]+$/);
    return m ? { id: accountId, restaurantId: Number(m[1]), detailsSubmitted: true } : null;
  }
}

let accounts: PayoutAccounts | undefined;

export function getPayoutAccounts(): PayoutAccounts {
  accounts ??= getConfig().PAYMENT_PROVIDER === "stripe" ? new StripePayoutAccounts() : new FakePayoutAccounts();
  return accounts;
}

export function setPayoutAccounts(a: PayoutAccounts | undefined) {
  accounts = a;
}
