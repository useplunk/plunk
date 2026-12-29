import type {NextFunction, Request, Response} from 'express';
import signale from 'signale';
import type Stripe from 'stripe';

import {STRIPE_WEBHOOK_SECRET} from '../app/constants.js';
import {stripe} from '../app/stripe.js';
import {SesEventService} from '../services/SesEventService.js';
import {SnsService} from '../services/SnsService.js';
import {StripeEventService} from '../services/StripeEventService.js';
import {CatchAsync} from '../utils/asyncHandler.js';
import {Controller, Post} from '../utils/routing.js';

/**
 * Webhooks Controller
 * Handles incoming webhooks from AWS SNS (SES events) and Stripe
 */
@Controller('webhooks')
export class Webhooks {
  /**
   * Receive SNS webhook notifications from AWS SES
   * Handles outbound email events: delivery, open, click, bounce, complaint
   * Handles inbound email notifications: received emails via SES receiving
   */
  @Post('sns')
  @CatchAsync
  public async receiveSNSWebhook(req: Request, res: Response, _next: NextFunction) {
    if (!(await SnsService.verifySignature(req.body as Record<string, string>))) {
      // Error level, not warn: this is indistinguishable from a working install right up
      // until someone notices that no engagement has been recorded for days. Every event
      // for every project drops here, and nothing else in the system counts the misses.
      signale.error(
        '[WEBHOOK] SNS signature verification failed — request rejected. All SES events are being dropped.',
      );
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

    let message;
    try {
      message = JSON.parse(req.body.Message);
    } catch {
      // Acknowledged: SNS would deliver the same unreadable payload again on every retry
      signale.warn('[WEBHOOK] SNS notification with an unreadable Message');
      return res.status(200).json({success: false, message: 'Unreadable message'});
    }

    if (message.notificationType === 'Received') {
      try {
        await SesEventService.receive(message);
      } catch (error) {
        // Acknowledged anyway: a retry would record the email again for the projects already done
        signale.error('[WEBHOOK] Error processing inbound email:', error);
      }
      return res.status(200).json({success: true});
    }

    // An error here is answered with a 5xx (the central handler), so SNS delivers the event again;
    // applyEvent only lets an error through while repeating the event is still safe.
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
  public async receiveStripeWebhook(req: Request, res: Response, _next: NextFunction) {
    if (!stripe) {
      signale.warn('[WEBHOOK] Stripe webhook received but billing is disabled');
      return res.status(404).json({success: false, error: 'Billing is disabled'});
    }

    const sig = req.headers['stripe-signature'];
    if (!sig) {
      signale.warn('[WEBHOOK] Missing Stripe signature header');
      return res.status(400).json({success: false, error: 'Missing signature'});
    }

    // Verified against the raw body, which app.ts keeps unparsed for this route
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, STRIPE_WEBHOOK_SECRET);
    } catch (err) {
      signale.error('[WEBHOOK] Stripe signature verification failed:', err);
      return res.status(400).json({success: false, error: 'Invalid signature'});
    }

    signale.info(`[WEBHOOK] Received Stripe event: ${event.type}`);

    // An error is answered with a 5xx by the central handler and Stripe delivers the event again;
    // each handler is written to be safe to run twice.
    await StripeEventService.handle(event);

    return res.status(200).json({success: true, received: true});
  }
}
