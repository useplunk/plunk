import {Controller, Post} from '@overnightjs/core';
import type {Request, Response} from 'express';
import signale from 'signale';
import type Stripe from 'stripe';

import {ProjectDisabledPaymentEmail} from '@plunk/email';
import React from 'react';

import {DASHBOARD_URI, LANDING_URI, STRIPE_ENABLED, STRIPE_WEBHOOK_SECRET} from '../app/constants.js';
import {stripe} from '../app/stripe.js';
import {prisma} from '../database/prisma.js';
import {CardVerificationService} from '../services/CardVerificationService.js';
import {MembershipService} from '../services/MembershipService.js';
import {NtfyService} from '../services/NtfyService.js';
import {OutstandingInvoiceService} from '../services/OutstandingInvoiceService.js';
import {ProjectStatusService} from '../services/ProjectStatusService.js';
import {QueueService} from '../services/QueueService.js';
import {SesEventService} from '../services/SesEventService.js';
import {SnsService} from '../services/SnsService.js';
import {CatchAsync} from '../utils/asyncHandler.js';

/**
 * Webhooks Controller
 * Handles incoming webhooks from external services (AWS SNS/SES)
 */
@Controller('webhooks')
export class Webhooks {
  /**
   * Receive SNS webhook notifications from AWS SES
   * Handles outbound email events: delivery, open, click, bounce, complaint
   * Handles inbound email notifications: received emails via SES receiving
   */
  @Post('sns')
  public async receiveSNSWebhook(req: Request, res: Response) {
    if (!(await SnsService.verifySignature(req.body as Record<string, string>))) {
      // Error level, not warn: this is indistinguishable from a working install right up
      // until someone notices that no engagement has been recorded for days. Every event
      // for every project drops here, and nothing else in the system counts the misses.
      signale.error('[WEBHOOK] SNS signature verification failed — request rejected. All SES events are being dropped.');
      return res.status(403).json({success: false, message: 'Invalid SNS signature'});
    }

    // A valid signature only proves AWS sent it: the topic must also be in our own account, or
    // anyone could subscribe this endpoint to a topic of theirs and publish forged events.
    // Checked before the subscription branch, so a foreign topic is never confirmed either.
    const topicOrigin = await SnsService.topicOrigin(req.body.TopicArn);
    if (topicOrigin === 'unknown') {
      // 5xx makes SNS retry, so a genuine event is delivered again once the lookup works
      return res.status(503).json({success: false, message: 'Could not verify SNS topic'});
    }
    if (topicOrigin === 'foreign') {
      signale.warn(`[WEBHOOK] SNS message rejected — topic is not in this AWS account: ${String(req.body.TopicArn)}`);
      return res.status(403).json({success: false, message: 'Untrusted SNS topic'});
    }

    if (req.body.Type === 'SubscriptionConfirmation') {
      const result = await SnsService.confirmSubscription(req.body.SubscribeURL);
      if (result === 'invalid') {
        return res.status(400).json({success: false, message: 'Invalid SubscribeURL'});
      }
      return res.status(200).json({
        success: result === 'confirmed',
        message: result === 'confirmed' ? 'Subscription confirmed' : 'Failed to confirm subscription',
      });
    }

    if (req.body.Type !== 'Notification') {
      signale.warn('[WEBHOOK] Unknown SNS message type:', req.body.Type);
      return res.status(200).json({success: false, message: 'Unknown message type'});
    }

    const message = JSON.parse(req.body.Message);

    if (message.notificationType === 'Received') {
      try {
        await SesEventService.receive(message);
      } catch (error) {
        // Acknowledged anyway: a retry would record the email again for the projects already done
        signale.error('[WEBHOOK] Error processing inbound email:', error);
      }
      return res.status(200).json({success: true});
    }

    // An error here is answered with a 5xx (the central handler), so SNS delivers the event
    // again: everything that must not happen twice is gated on the row's earlier state.
    const result = await SesEventService.applyEvent(message);

    if (result === 'missing-id') {
      return res.status(400).json({success: false, error: 'No messageId found'});
    }
    if (result === 'unknown') {
      return res.status(404).json({success: false, error: 'Email not found'});
    }
    return res.status(200).json({success: true});
  }

  /**
   * Receive Stripe webhook notifications
   * Handles subscription and payment events: checkout.session.completed, invoice.paid, etc.
   */
  @Post('incoming/stripe')
  @CatchAsync
  public async receiveStripeWebhook(req: Request, res: Response) {
    if (!STRIPE_ENABLED || !stripe) {
      signale.warn('[WEBHOOK] Stripe webhook received but billing is disabled');
      return res.status(404).json({success: false, error: 'Billing is disabled'});
    }

    try {
      const sig = req.headers['stripe-signature'];

      if (!sig) {
        signale.warn('[WEBHOOK] Missing Stripe signature header');
        return res.status(400).json({success: false, error: 'Missing signature'});
      }

      // Verify webhook signature using raw body
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body, sig, STRIPE_WEBHOOK_SECRET);
      } catch (err) {
        signale.error('[WEBHOOK] Stripe signature verification failed:', err);
        return res.status(400).json({success: false, error: 'Invalid signature'});
      }

      signale.info(`[WEBHOOK] Received Stripe event: ${event.type}`);

      switch (event.type) {
        case 'checkout.session.completed': {
          const session = event.data.object;
          const customerId = session.customer as string;
          const subscriptionId = session.subscription as string;
          const projectId = session.client_reference_id; // Assuming project ID is passed as reference

          if (!projectId) {
            signale.warn('[WEBHOOK] No client_reference_id in checkout session');
            break;
          }

          // The card Checkout saved. Recorded before anything else so that the card-change
          // webhooks Checkout may also fire recognise it as already in hand, not a new card.
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          const paymentMethodId =
            typeof subscription.default_payment_method === 'string'
              ? subscription.default_payment_method
              : (subscription.default_payment_method?.id ?? null);

          // Subscribing again from an outdated price (see Users.createCheckoutSession). The
          // customer has been paying already, so no verification charge: a card that fails the
          // next renewal pauses sending like any other.
          const replacesSubscription = session.metadata?.replacesSubscription;
          if (replacesSubscription) {
            // Conditional on the old subscription still being the project's, so that of two
            // Checkouts for the same switch (two tabs) exactly one wins. Moving the project
            // first also leaves the old subscription's deletion webhook no project to clear.
            const claim = await prisma.project.updateMany({
              where: {id: projectId, subscription: replacesSubscription},
              data: {customer: customerId, subscription: subscriptionId, cardVerificationPaymentMethod: paymentMethodId},
            });

            if (claim.count === 0) {
              const current = await prisma.project.findUnique({where: {id: projectId}, select: {subscription: true}});
              if (current?.subscription !== subscriptionId) {
                await stripe.subscriptions.cancel(subscriptionId);
                signale.warn(`[WEBHOOK] Surplus replacement ${subscriptionId} for project ${projectId} canceled`);
                break;
              }
              // Otherwise a redelivery of this event: make sure the old subscription is closed.
            }

            const project = await prisma.project.findUniqueOrThrow({where: {id: projectId}});
            await stripe.customers.update(customerId, {name: project.name});

            // Bills the usage reported to the old customer so far. Checked first: cancelling an
            // already-cancelled subscription throws, and the redelivery would retry forever.
            const previous = await stripe.subscriptions.retrieve(replacesSubscription);
            if (previous.status !== 'canceled') {
              await stripe.subscriptions.cancel(replacesSubscription, {invoice_now: true, prorate: false});
            }

            if (claim.count > 0) {
              signale.success(`[WEBHOOK] Project ${projectId} moved from ${replacesSubscription} to ${subscriptionId}`);
              await NtfyService.notifySubscriptionStarted(project.name, projectId, subscriptionId);
            }
            break;
          }

          // Update project with customer and subscription IDs. PENDING until the off-session
          // charge returns a verdict; the project is usable in the meantime, which is a few
          // seconds of exposure against a signal that otherwise takes a month to arrive.
          const updatedProject = await prisma.project.update({
            where: {id: projectId},
            data: {
              customer: customerId,
              subscription: subscriptionId,
              cardVerification: 'PENDING',
              cardVerificationAt: new Date(),
              cardVerificationSession: session.id,
              cardVerificationPaymentMethod: paymentMethodId,
              cardVerificationAttempts: 0,
            },
          });

          await stripe.customers.update(customerId, {name: updatedProject.name});

          const promoField = session.custom_fields?.find((f) => f.key === 'promo_code');
          const promoCode = promoField?.text?.value?.trim().toUpperCase();
          if (promoCode && promoCode !== 'SWITCH') {
            signale.info(`[WEBHOOK] Unknown promo code "${promoCode}" entered for project ${projectId}`);
          }

          // Verify the card accepts a merchant-initiated charge before trusting it with a
          // month of usage. Queued rather than inline: confirming a PaymentIntent can outlast
          // Stripe's webhook timeout, and a timeout means a redelivery — and a second charge.
          // Credit for the verification charge is applied by the job, once the outcome is known.
          await QueueService.queueCardVerification({
            projectId,
            customerId,
            currency: session.currency ?? 'eur',
            attemptKey: session.id,
            ...(paymentMethodId && {paymentMethodId}),
            ...(promoCode && {promoCode}),
          });

          signale.success(`[WEBHOOK] Checkout completed for project ${projectId}, card verification queued`);

          await NtfyService.notifySubscriptionStarted(updatedProject.name, projectId, subscriptionId);
          break;
        }

        case 'invoice.paid': {
          const invoice = event.data.object;
          const customerId = invoice.customer as string;

          const project = await prisma.project.findUnique({
            where: {customer: customerId},
          });

          if (!project) {
            signale.warn(`[WEBHOOK] No project found for customer ${customerId}`);
            break;
          }

          // Verification invoices are bookkeeping for a charge the verification job already
          // handled; they neither settle debt nor deserve an alert.
          if (invoice.metadata?.plunk_purpose === 'card_verification') {
            break;
          }

          signale.success(`[WEBHOOK] Invoice paid for project ${project.name} (${project.id})`);

          // Re-enable the project only if it was previously disabled for a failed payment.
          // Projects disabled for other reasons (reputation, phishing, manual) must stay disabled.
          if (project.disabled && project.disabledReason === 'PAYMENT_FAILED') {
            // Only once nothing is owed: a paid invoice alone is not enough, since the 0.00
            // first invoice of a brand-new subscription is paid too.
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
          break;
        }

        case 'invoice.payment_failed': {
          const invoice = event.data.object;
          const customerId = invoice.customer as string;

          // Only disable projects that are already consuming (recurring billing).
          // If billing_reason is 'subscription_create', this is a first-time payment
          // attempt and the project has never had an active subscription — don't disable.
          if (invoice.billing_reason === 'subscription_create') {
            signale.info(
              `[WEBHOOK] Payment failed on initial subscription attempt for customer ${customerId}, skipping disable`,
            );
            break;
          }

          const project = await prisma.project.findUnique({
            where: {customer: customerId},
          });

          if (!project) {
            signale.warn(`[WEBHOOK] No project found for customer ${customerId}`);
            break;
          }

          // Stripe retries a failed renewal several times; only the first failure pauses and notifies
          if ((await ProjectStatusService.pause(project.id, 'PAYMENT_FAILED')) !== 'paused') {
            break;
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
          break;
        }

        case 'customer.subscription.deleted': {
          const subscription = event.data.object;
          const subscriptionId = subscription.id;

          const project = await prisma.project.findUnique({
            where: {subscription: subscriptionId},
          });

          if (!project) {
            signale.warn(`[WEBHOOK] No project found for subscription ${subscriptionId}`);
            break;
          }

          await prisma.project.update({
            where: {id: project.id},
            data: {
              subscription: null,
            },
          });

          signale.warn(`[WEBHOOK] Subscription deleted for project ${project.name} (${project.id})`);

          await NtfyService.notifySubscriptionCancelled(project.name, project.id, subscriptionId);
          break;
        }

        case 'customer.updated': {
          const customer = event.data.object;
          const previous = event.data.previous_attributes as Partial<Stripe.Customer> | undefined;
          const paymentMethod = customer.invoice_settings?.default_payment_method;
          const paymentMethodId = typeof paymentMethod === 'string' ? paymentMethod : paymentMethod?.id;

          // Only a newly chosen default card matters here; a cleared one leaves nothing to test.
          if (previous?.invoice_settings?.default_payment_method !== undefined && paymentMethodId) {
            await CardVerificationService.handlePaymentMethodChange(customer.id, paymentMethodId);
          }
          break;
        }

        case 'customer.subscription.updated': {
          const subscription = event.data.object;
          const subscriptionId = subscription.id;
          const previous = event.data.previous_attributes as Partial<Stripe.Subscription> | undefined;
          const newPaymentMethod = subscription.default_payment_method;
          const newPaymentMethodId = typeof newPaymentMethod === 'string' ? newPaymentMethod : newPaymentMethod?.id;

          // The portal may set the card on the subscription rather than the customer. Same
          // handling either way; the handler ignores the change it makes itself.
          if (previous?.default_payment_method !== undefined && newPaymentMethodId) {
            await CardVerificationService.handlePaymentMethodChange(subscription.customer as string, newPaymentMethodId);
          }

          const project = await prisma.project.findUnique({
            where: {subscription: subscriptionId},
          });

          if (!project) {
            signale.warn(`[WEBHOOK] No project found for subscription ${subscriptionId}`);
            break;
          }

          signale.info(`[WEBHOOK] Subscription updated for project ${project.name} (${project.id})`);
          signale.info(
            `[WEBHOOK] Status: ${subscription.status}, Cancel at period end: ${subscription.cancel_at_period_end}`,
          );

          await NtfyService.notifySubscriptionUpdated(project.name, project.id);
          break;
        }

        case 'radar.early_fraud_warning.created': {
          const warning = event.data.object as Stripe.Radar.EarlyFraudWarning;
          const chargeId = typeof warning.charge === 'string' ? warning.charge : warning.charge?.id;

          if (!chargeId) {
            signale.warn('[WEBHOOK] radar.early_fraud_warning.created missing charge ID');
            break;
          }

          signale.warn(`[WEBHOOK] Early fraud warning received for charge ${chargeId} (${warning.fraud_type})`);

          // Retrieve the charge to get card fingerprint and customer email
          const charge = await stripe.charges.retrieve(chargeId, {
            expand: ['payment_method_details', 'billing_details'],
          });

          const cardFingerprint = charge.payment_method_details?.card?.fingerprint ?? null;
          const customerEmail = charge.billing_details?.email ?? null;

          try {
            await stripe.refunds.create({charge: chargeId});
            signale.success(`[WEBHOOK] Refunded charge ${chargeId} due to early fraud warning`);
          } catch (refundError) {
            signale.error(`[WEBHOOK] Failed to refund charge ${chargeId}:`, refundError);
          }

          // Add card fingerprint and email to Stripe Radar blocklist value lists
          if (cardFingerprint) {
            try {
              const lists = await stripe.radar.valueLists.list({alias: 'blocked_card_fingerprints'});
              let listId: string;

              const existingList = lists.data[0];
              if (existingList) {
                listId = existingList.id;
              } else {
                const newList = await stripe.radar.valueLists.create({
                  alias: 'blocked_card_fingerprints',
                  name: 'Blocked Card Fingerprints',
                  item_type: 'card_fingerprint',
                });
                listId = newList.id;
              }

              await stripe.radar.valueListItems.create({value_list: listId, value: cardFingerprint});
              signale.success(`[WEBHOOK] Added card fingerprint ${cardFingerprint} to Radar blocklist`);
            } catch (blocklistError) {
              signale.error(`[WEBHOOK] Failed to add card fingerprint to Radar blocklist:`, blocklistError);
            }
          }

          if (customerEmail) {
            try {
              const emailLists = await stripe.radar.valueLists.list({alias: 'blocked_emails'});
              let emailListId: string;

              const existingEmailList = emailLists.data[0];
              if (existingEmailList) {
                emailListId = existingEmailList.id;
              } else {
                const newList = await stripe.radar.valueLists.create({
                  alias: 'blocked_emails',
                  name: 'Blocked Emails',
                  item_type: 'email',
                });
                emailListId = newList.id;
              }

              await stripe.radar.valueListItems.create({value_list: emailListId, value: customerEmail});
              signale.success(`[WEBHOOK] Added email ${customerEmail} to Radar blocklist`);
            } catch (blocklistError) {
              signale.error(`[WEBHOOK] Failed to add email to Radar blocklist:`, blocklistError);
            }
          }

          await NtfyService.notifyEarlyFraudWarning(chargeId, warning.fraud_type, cardFingerprint, customerEmail);
          break;
        }

        default:
          signale.info(`[WEBHOOK] Unhandled Stripe event type: ${event.type}`);
          break;
      }

      return res.status(200).json({success: true, received: true});
    } catch (error) {
      signale.error('[WEBHOOK] Error processing Stripe webhook:', error);
      return res.status(400).json({success: false, error: 'Webhook processing failed'});
    }
  }
}
