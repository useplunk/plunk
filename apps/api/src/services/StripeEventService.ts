import {ProjectDisabledPaymentEmail} from '@plunk/email';
import React from 'react';
import signale from 'signale';
import type Stripe from 'stripe';

import {DASHBOARD_URI, LANDING_URI} from '../app/constants.js';
import {prisma} from '../database/prisma.js';

import {BillingService, billing, CHECKOUT, isVerificationInvoice, promoCodeOf, stripeId} from './BillingService.js';
import {CardVerificationService} from './CardVerificationService.js';
import {MembershipService} from './MembershipService.js';
import {NtfyService} from './NtfyService.js';
import {OutstandingInvoiceService} from './OutstandingInvoiceService.js';
import {ProjectStatusService} from './ProjectStatusService.js';

const RADAR_BLOCKED_CARDS = {
  alias: 'blocked_card_fingerprints',
  name: 'Blocked Card Fingerprints',
  itemType: 'card_fingerprint',
} as const;
const RADAR_BLOCKED_EMAILS = {alias: 'blocked_emails', name: 'Blocked Emails', itemType: 'email'} as const;

/** What Plunk does with each Stripe webhook event. */
export class StripeEventService {
  public static async handle(event: Stripe.Event): Promise<void> {
    switch (event.type) {
      case 'checkout.session.completed':
        return this.checkoutCompleted(event.data.object);
      case 'invoice.paid':
        return this.invoicePaid(event.data.object);
      case 'invoice.payment_failed':
        return this.invoicePaymentFailed(event.data.object);
      case 'customer.subscription.deleted':
        return this.subscriptionDeleted(event.data.object);
      case 'customer.updated': {
        const customer = event.data.object;
        const previous = event.data.previous_attributes as Partial<Stripe.Customer> | undefined;
        const paymentMethodId = stripeId(customer.invoice_settings?.default_payment_method);

        // Only a newly chosen default card matters here; a cleared one leaves nothing to test.
        if (previous?.invoice_settings?.default_payment_method !== undefined && paymentMethodId) {
          await CardVerificationService.handlePaymentMethodChange(customer.id, paymentMethodId);
        }
        return;
      }
      case 'customer.subscription.updated':
        return this.subscriptionUpdated(
          event.data.object,
          event.data.previous_attributes as Partial<Stripe.Subscription> | undefined,
        );
      case 'radar.early_fraud_warning.created':
        return this.earlyFraudWarning(event.data.object);
      default:
        signale.info(`[WEBHOOK] Unhandled Stripe event type: ${event.type}`);
    }
  }

  private static async checkoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const client = billing();
    const customerId = stripeId(session.customer);
    const subscriptionId = stripeId(session.subscription);
    // Checkout is created with the project as its reference (see Users.createCheckoutSession)
    const projectId = session.client_reference_id;

    if (!projectId || !customerId || !subscriptionId) {
      signale.warn('[WEBHOOK] Checkout session without a project, customer or subscription');
      return;
    }

    // The card Checkout saved. Recorded before anything else so that the card-change webhooks
    // Checkout may also fire recognise it as already in hand, not a new card.
    const subscription = await client.subscriptions.retrieve(subscriptionId);
    const paymentMethodId = stripeId(subscription.default_payment_method);

    // Subscribing again from an outdated price. The customer has been paying already, so no
    // verification charge: a card that fails the next renewal pauses sending like any other.
    const replacesSubscription = session.metadata?.[CHECKOUT.replacesSubscription];
    if (replacesSubscription) {
      // Conditional on the old subscription still being the project's, so that of two Checkouts
      // for the same switch (two tabs) exactly one wins. Moving the project first also leaves
      // the old subscription's deletion webhook no project to clear.
      const claim = await prisma.project.updateMany({
        where: {id: projectId, subscription: replacesSubscription},
        data: {customer: customerId, subscription: subscriptionId, cardVerificationPaymentMethod: paymentMethodId},
      });

      if (claim.count === 0) {
        const current = await prisma.project.findUnique({where: {id: projectId}, select: {subscription: true}});
        if (current?.subscription !== subscriptionId) {
          await BillingService.cancelSubscription(subscriptionId, {billUsage: false});
          signale.warn(`[WEBHOOK] Surplus replacement ${subscriptionId} for project ${projectId} canceled`);
          return;
        }
        // Otherwise a redelivery of this event: make sure the old subscription is closed.
      }

      const project = await prisma.project.findUniqueOrThrow({where: {id: projectId}});
      await client.customers.update(customerId, {name: project.name});

      // Bills the usage reported to the old customer so far
      await BillingService.cancelSubscription(replacesSubscription, {billUsage: true});

      if (claim.count > 0) {
        signale.success(`[WEBHOOK] Project ${projectId} moved from ${replacesSubscription} to ${subscriptionId}`);
        await NtfyService.notifySubscriptionStarted(project.name, projectId, subscriptionId);
      }
      return;
    }

    const promoCode = promoCodeOf(session);
    if (promoCode && promoCode !== CHECKOUT.switchPromoCode) {
      signale.info(`[WEBHOOK] Unknown promo code "${promoCode}" entered for project ${projectId}`);
    }

    // PENDING until the off-session charge returns a verdict; the project is usable in the
    // meantime, which is a few seconds of exposure against a signal that otherwise takes a month.
    // Queued rather than inline: confirming a PaymentIntent can outlast Stripe's webhook timeout,
    // and a timeout means a redelivery -- and a second charge.
    await BillingService.startCardVerification(
      projectId,
      {
        customerId,
        currency: session.currency ?? 'eur',
        attemptKey: session.id,
        ...(paymentMethodId && {paymentMethodId}),
        ...(promoCode && {promoCode}),
      },
      {customer: customerId, subscription: subscriptionId},
    );

    const project = await prisma.project.findUniqueOrThrow({where: {id: projectId}, select: {name: true}});
    await client.customers.update(customerId, {name: project.name});

    signale.success(`[WEBHOOK] Checkout completed for project ${projectId}, card verification queued`);
    await NtfyService.notifySubscriptionStarted(project.name, projectId, subscriptionId);
  }

  private static async invoicePaid(invoice: Stripe.Invoice): Promise<void> {
    const customerId = stripeId(invoice.customer);
    const project = customerId ? await prisma.project.findUnique({where: {customer: customerId}}) : null;

    if (!customerId || !project) {
      signale.warn(`[WEBHOOK] No project found for customer ${customerId}`);
      return;
    }

    // Verification invoices are bookkeeping for a charge the verification job already handled;
    // they neither settle debt nor deserve an alert.
    if (isVerificationInvoice(invoice)) {
      return;
    }

    signale.success(`[WEBHOOK] Invoice paid for project ${project.name} (${project.id})`);

    // Only a payment pause lifts here; reputation, phishing and manual pauses stay. And only once
    // nothing is owed: the 0.00 first invoice of a brand-new subscription is paid too.
    if (project.disabled && project.disabledReason === 'PAYMENT_FAILED') {
      const outstanding = await OutstandingInvoiceService.list(customerId);

      if (outstanding.length === 0) {
        if (await ProjectStatusService.resume(project.id, ['PAYMENT_FAILED'])) {
          signale.success(`[WEBHOOK] Project ${project.name} (${project.id}) re-enabled after payment`);
        }
      } else {
        signale.info(
          `[WEBHOOK] Project ${project.name} (${project.id}) still has ${outstanding.length} outstanding invoice(s), staying paused`,
        );
      }
    }

    await NtfyService.notifyInvoicePaid(project.name, project.id);
  }

  private static async invoicePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
    const customerId = stripeId(invoice.customer);

    // A first payment attempt on a subscription that never ran: nothing to pause
    if (invoice.billing_reason === 'subscription_create') {
      signale.info(
        `[WEBHOOK] Payment failed on initial subscription attempt for customer ${customerId}, skipping disable`,
      );
      return;
    }

    const project = customerId ? await prisma.project.findUnique({where: {customer: customerId}}) : null;

    if (!project) {
      signale.warn(`[WEBHOOK] No project found for customer ${customerId}`);
      return;
    }

    // Stripe retries a failed renewal several times; only the first failure pauses and notifies
    if ((await ProjectStatusService.pause(project.id, 'PAYMENT_FAILED')) !== 'paused') {
      return;
    }

    signale.warn(`[WEBHOOK] Payment failed for project ${project.name} (${project.id}), project paused`);

    await NtfyService.notifyProjectDisabledForPayment(project.name, project.id);
    await MembershipService.emailMembers(
      project.id,
      'Project Disabled - Payment Failed',
      React.createElement(ProjectDisabledPaymentEmail, {
        projectName: project.name,
        projectId: project.id,
        dashboardUrl: DASHBOARD_URI,
        landingUrl: LANDING_URI,
      }),
    );
  }

  private static async subscriptionDeleted(subscription: Stripe.Subscription): Promise<void> {
    const project = await prisma.project.findUnique({where: {subscription: subscription.id}});

    if (!project) {
      signale.warn(`[WEBHOOK] No project found for subscription ${subscription.id}`);
      return;
    }

    await prisma.project.update({where: {id: project.id}, data: {subscription: null}});

    signale.warn(`[WEBHOOK] Subscription deleted for project ${project.name} (${project.id})`);
    await NtfyService.notifySubscriptionCancelled(project.name, project.id, subscription.id);
  }

  private static async subscriptionUpdated(
    subscription: Stripe.Subscription,
    previous: Partial<Stripe.Subscription> | undefined,
  ): Promise<void> {
    const paymentMethodId = stripeId(subscription.default_payment_method);
    const customerId = stripeId(subscription.customer);

    // The portal may set the card on the subscription rather than the customer. Same handling
    // either way; the handler ignores the change it makes itself.
    if (previous?.default_payment_method !== undefined && paymentMethodId && customerId) {
      await CardVerificationService.handlePaymentMethodChange(customerId, paymentMethodId);
    }

    const project = await prisma.project.findUnique({where: {subscription: subscription.id}});

    if (!project) {
      signale.warn(`[WEBHOOK] No project found for subscription ${subscription.id}`);
      return;
    }

    signale.info(
      `[WEBHOOK] Subscription updated for project ${project.name} (${project.id}): status ${subscription.status}, cancel at period end ${subscription.cancel_at_period_end}`,
    );
    await NtfyService.notifySubscriptionUpdated(project.name, project.id);
  }

  /**
   * A card issuer flagged a charge as likely fraud: refund it before it becomes a dispute, and
   * block the card and the email on Radar so the same buyer cannot subscribe again.
   */
  private static async earlyFraudWarning(warning: Stripe.Radar.EarlyFraudWarning): Promise<void> {
    const chargeId = stripeId(warning.charge);

    if (!chargeId) {
      signale.warn('[WEBHOOK] radar.early_fraud_warning.created missing charge ID');
      return;
    }

    signale.warn(`[WEBHOOK] Early fraud warning received for charge ${chargeId} (${warning.fraud_type})`);

    const client = billing();
    const charge = await client.charges.retrieve(chargeId, {expand: ['payment_method_details', 'billing_details']});
    const cardFingerprint = charge.payment_method_details?.card?.fingerprint ?? null;
    const customerEmail = charge.billing_details?.email ?? null;

    // Each step on its own: a failed refund must not stop the blocks, nor one block the other
    try {
      await client.refunds.create({charge: chargeId});
      signale.success(`[WEBHOOK] Refunded charge ${chargeId} due to early fraud warning`);
    } catch (error) {
      signale.error(`[WEBHOOK] Failed to refund charge ${chargeId}:`, error);
    }

    for (const [list, value] of [
      [RADAR_BLOCKED_CARDS, cardFingerprint],
      [RADAR_BLOCKED_EMAILS, customerEmail],
    ] as const) {
      if (!value) continue;
      try {
        await BillingService.blockOnRadar(list, value);
        signale.success(`[WEBHOOK] Added ${value} to Radar list ${list.alias}`);
      } catch (error) {
        signale.error(`[WEBHOOK] Failed to add ${value} to Radar list ${list.alias}:`, error);
      }
    }

    await NtfyService.notifyEarlyFraudWarning(chargeId, warning.fraud_type, cardFingerprint, customerEmail);
  }
}
