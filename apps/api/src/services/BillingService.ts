import type {BillingConsumption, BillingInvoices} from '@plunk/types';
import signale from 'signale';
import type Stripe from 'stripe';

import type {CardVerificationJobData} from '../jobs/jobData.js';
import {DASHBOARD_URI, STRIPE_PRICE_EMAIL_USAGE} from '../app/constants.js';
import {stripe} from '../app/stripe.js';
import {prisma} from '../database/prisma.js';
import {HttpException} from '../exceptions/index.js';

import {QueueService} from './QueueService.js';

/**
 * Names shared between the Checkout session Plunk creates and the webhook that reads it back.
 * Changing one side without the other breaks a live checkout, so both read them from here.
 */
export const CHECKOUT = {
  /** Custom field the customer can type a promo code into */
  promoField: 'promo_code',
  /** The promo code that means "switching from another provider", which needs no handling */
  switchPromoCode: 'SWITCH',
  /** Metadata naming the subscription a checkout replaces (moving off an outdated price) */
  replacesSubscription: 'replacesSubscription',
} as const;

/** Metadata marking Stripe objects Plunk creates for the card verification charge. */
export const VERIFICATION_METADATA = {plunk_purpose: 'card_verification'} as const;

/** Whether a Stripe invoice is the card verification's own bookkeeping rather than usage. */
export function isVerificationInvoice(invoice: Pick<Stripe.Invoice, 'metadata'>): boolean {
  return invoice.metadata?.plunk_purpose === VERIFICATION_METADATA.plunk_purpose;
}

/**
 * Whether an invoice is money the customer still owes. `open` covers invoices Stripe is still
 * retrying; `uncollectible` covers the ones it gave up on, which remain payable and remain debt.
 * A verification invoice is our bookkeeping, not the customer's debt.
 */
export function isOutstandingInvoice(invoice: Stripe.Invoice): boolean {
  return (
    (invoice.status === 'open' || invoice.status === 'uncollectible') &&
    invoice.amount_remaining > 0 &&
    !isVerificationInvoice(invoice)
  );
}

/** The id of an expandable Stripe field, whether Stripe sent the id or the expanded object. */
export function stripeId(value: string | {id: string} | null | undefined): string | null {
  return typeof value === 'string' ? value : (value?.id ?? null);
}

/** The promo code a checkout session carries, normalized. */
export function promoCodeOf(session: Stripe.Checkout.Session): string | undefined {
  const field = session.custom_fields?.find(f => f.key === CHECKOUT.promoField);
  return field?.text?.value?.trim().toUpperCase() || undefined;
}

/**
 * The Stripe client, for code that only runs with billing on.
 * @throws 404 when billing is not enabled on this instance
 */
export function billing(): Stripe {
  if (!stripe) {
    throw new HttpException(404, 'Billing is not enabled');
  }
  return stripe;
}

export class BillingService {
  /**
   * Whether a subscription is on an outdated price and should be replaced through a new
   * Checkout. Not for one that is ending, already scheduled for a change, or on the current price.
   */
  public static async needsUpdate(subscriptionId: string): Promise<boolean> {
    const subscription = await billing().subscriptions.retrieve(subscriptionId);
    if (subscription.status === 'canceled' || subscription.status === 'incomplete_expired' || subscription.schedule) {
      return false;
    }
    return subscription.items.data.some(item => item.price.id !== STRIPE_PRICE_EMAIL_USAGE);
  }

  /**
   * End a subscription. With `billUsage`, the usage metered so far is invoiced today instead of
   * being dropped with the subscription. Safe to call again: an already-cancelled or missing one
   * is left alone.
   */
  public static async cancelSubscription(subscriptionId: string, {billUsage}: {billUsage: boolean}): Promise<void> {
    const client = billing();
    let subscription: Stripe.Subscription;
    try {
      subscription = await client.subscriptions.retrieve(subscriptionId);
    } catch (error) {
      // Gone from Stripe (deleted there, or from another Stripe account): nothing left to end
      if ((error as InstanceType<typeof Stripe.errors.StripeError>).code === 'resource_missing') {
        signale.warn(`[BILLING] Subscription ${subscriptionId} no longer exists in Stripe, treating it as cancelled`);
        return;
      }
      throw error;
    }

    if (subscription.status === 'canceled' || subscription.status === 'incomplete_expired') {
      return;
    }

    await client.subscriptions.cancel(subscriptionId, billUsage ? {invoice_now: true, prorate: false} : undefined);
  }

  /**
   * Start a card verification attempt: mark the project PENDING and queue the charge. The
   * attempt key is the checkout session (`cs_…`) for a new subscription, or the payment method
   * (`pm_…`) for a changed card; the Stripe idempotency key is derived from it, so a retry under
   * the same key can never charge twice.
   */
  public static async startCardVerification(
    projectId: string,
    attempt: Omit<CardVerificationJobData, 'projectId'>,
    extra: {subscription?: string; customer?: string} = {},
  ): Promise<void> {
    await prisma.project.update({
      where: {id: projectId},
      data: {
        ...extra,
        cardVerification: 'PENDING',
        cardVerificationAt: new Date(),
        cardVerificationSession: attempt.attemptKey,
        cardVerificationAttempts: 0,
        cardVerificationPaymentMethod: attempt.paymentMethodId ?? null,
      },
    });

    await QueueService.queueCardVerification({projectId, ...attempt});
  }

  /** Whether an attempt key came from a checkout session (a new subscription). */
  public static isCheckoutAttempt(attemptKey: string): boolean {
    return attemptKey.startsWith('cs_');
  }

  /**
   * Add a value to a Stripe Radar block list, creating the list the first time. Radar then
   * refuses future payments from it.
   */
  public static async blockOnRadar(
    list: {alias: string; name: string; itemType: Stripe.Radar.ValueListCreateParams.ItemType},
    value: string,
  ): Promise<void> {
    const client = billing();
    const existing = (await client.radar.valueLists.list({alias: list.alias})).data[0];
    const listId =
      existing?.id ??
      (await client.radar.valueLists.create({alias: list.alias, name: list.name, item_type: list.itemType})).id;

    await client.radar.valueListItems.create({value_list: listId, value});
  }

  /** Usage, credits and the upcoming invoice for the billing page. */
  public static async consumption(customerId: string, subscriptionId: string): Promise<BillingConsumption> {
    const client = billing();
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    let upcomingInvoice: Stripe.Invoice | null = null;
    try {
      upcomingInvoice = await client.invoices.createPreview({customer: customerId, subscription: subscriptionId});
    } catch (error) {
      // Normal for a new subscription, or one with no usage yet
      signale.error('[BILLING] Error retrieving upcoming invoice:', error);
    }

    // There is one metered price, so the first line is the email usage. The preview does not
    // expand prices, so the line cannot be matched by price id.
    const totalUsage = upcomingInvoice?.lines.data[0]?.quantity ?? 0;

    const customer = await client.customers.retrieve(customerId);
    // Stripe keeps the balance in cents, negative when the customer has credit
    const credits = customer.deleted
      ? null
      : {
          balance: customer.balance || 0,
          hasCredits: (customer.balance || 0) < 0,
          creditAmount: Math.max(0, -(customer.balance || 0)),
          currency: customer.currency || 'usd',
        };

    return {
      period: {start: startOfMonth.toISOString(), end: now.toISOString()},
      usage: {total: totalUsage},
      credits,
      upcomingInvoice: upcomingInvoice
        ? {
            amountDue: upcomingInvoice.amount_due,
            currency: upcomingInvoice.currency,
            periodStart: upcomingInvoice.period_start
              ? new Date(upcomingInvoice.period_start * 1000).toISOString()
              : startOfMonth.toISOString(),
            periodEnd: upcomingInvoice.period_end
              ? new Date(upcomingInvoice.period_end * 1000).toISOString()
              : now.toISOString(),
            subtotal: upcomingInvoice.subtotal ?? 0,
            total: upcomingInvoice.total ?? 0,
          }
        : null,
    };
  }

  /** A customer's invoices for the billing page, with the ones still owed picked out. */
  public static async invoices(customerId: string): Promise<BillingInvoices> {
    const invoices = await billing().invoices.list({customer: customerId, limit: 100});
    const unpaid = invoices.data.filter(isOutstandingInvoice);
    const iso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);

    return {
      invoices: invoices.data.map(invoice => ({
        id: invoice.id,
        number: invoice.number,
        status: invoice.status,
        amountDue: invoice.amount_due,
        amountPaid: invoice.amount_paid,
        currency: invoice.currency,
        created: new Date(invoice.created * 1000).toISOString(),
        periodStart: iso(invoice.period_start),
        periodEnd: iso(invoice.period_end),
        hostedInvoiceUrl: invoice.hosted_invoice_url,
        invoicePdf: invoice.invoice_pdf,
        subtotal: invoice.subtotal,
        total: invoice.total,
        paid: invoice.status === 'paid',
      })),
      hasUnpaidInvoices: unpaid.length > 0,
      unpaidInvoices: unpaid.map(invoice => ({
        id: invoice.id,
        number: invoice.number,
        amountDue: invoice.amount_due,
        currency: invoice.currency,
        dueDate: iso(invoice.due_date),
        hostedInvoiceUrl: invoice.hosted_invoice_url,
      })),
    };
  }

  /** A Stripe billing portal session for the customer. */
  public static async portalUrl(customerId: string): Promise<string> {
    const session = await billing().billingPortal.sessions.create({
      customer: customerId,
      return_url: `${DASHBOARD_URI}/settings?tab=billing`,
    });
    return session.url;
  }
}
