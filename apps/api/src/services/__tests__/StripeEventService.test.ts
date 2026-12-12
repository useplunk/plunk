import type Stripe from 'stripe';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {BillingService} from '../BillingService';
import {StripeEventService} from '../StripeEventService';
import {factories, getPrismaClient} from '../../../../../test/helpers';

const stripeMock = vi.hoisted(() => ({
  subscriptions: {retrieve: vi.fn(), cancel: vi.fn()},
  customers: {update: vi.fn()},
  invoices: {list: vi.fn()},
  charges: {retrieve: vi.fn()},
  refunds: {create: vi.fn()},
  radar: {valueLists: {list: vi.fn(), create: vi.fn()}, valueListItems: {create: vi.fn()}},
}));
const queueMock = vi.hoisted(() => ({queueCardVerification: vi.fn()}));

vi.mock('../../app/stripe.js', () => ({stripe: stripeMock}));
vi.mock('../QueueService.js', () => ({QueueService: queueMock}));
vi.mock('../NtfyService.js', () => ({
  NtfyService: new Proxy({}, {get: () => vi.fn()}),
}));
vi.mock('@plunk/email', () => ({sendPlatformEmail: vi.fn(), ProjectDisabledPaymentEmail: vi.fn()}));

const prisma = getPrismaClient();

const event = (type: string, object: unknown, previous?: unknown) =>
  ({type, data: {object, previous_attributes: previous}}) as unknown as Stripe.Event;

const checkout = (projectId: string, extra: Record<string, unknown> = {}) => ({
  id: 'cs_test_1',
  customer: 'cus_new',
  subscription: 'sub_new',
  client_reference_id: projectId,
  currency: 'eur',
  metadata: {},
  custom_fields: [{key: 'promo_code', text: {value: ' welcome '}}],
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  stripeMock.subscriptions.retrieve.mockImplementation(async (id: string) => ({
    id,
    status: 'active',
    default_payment_method: {id: 'pm_saved'},
  }));
  stripeMock.invoices.list.mockResolvedValue({data: []});
});

describe('StripeEventService', () => {
  describe('checkout.session.completed', () => {
    it('attaches a new subscription and queues one card verification for the checkout', async () => {
      const project = await factories.createProject();

      await StripeEventService.handle(event('checkout.session.completed', checkout(project.id)));

      const updated = await prisma.project.findUniqueOrThrow({where: {id: project.id}});
      expect(updated).toMatchObject({
        customer: 'cus_new',
        subscription: 'sub_new',
        cardVerification: 'PENDING',
        cardVerificationSession: 'cs_test_1',
        cardVerificationPaymentMethod: 'pm_saved',
        cardVerificationAttempts: 0,
      });
      expect(queueMock.queueCardVerification).toHaveBeenCalledWith({
        projectId: project.id,
        customerId: 'cus_new',
        currency: 'eur',
        attemptKey: 'cs_test_1',
        paymentMethodId: 'pm_saved',
        promoCode: 'WELCOME',
      });
    });

    it('moves a project off its outdated subscription and bills the old one now', async () => {
      const project = await factories.createProject();
      await prisma.project.update({where: {id: project.id}, data: {customer: 'cus_old', subscription: 'sub_old'}});

      await StripeEventService.handle(
        event('checkout.session.completed', checkout(project.id, {metadata: {replacesSubscription: 'sub_old'}})),
      );

      const updated = await prisma.project.findUniqueOrThrow({where: {id: project.id}});
      expect(updated.subscription).toBe('sub_new');
      expect(stripeMock.subscriptions.cancel).toHaveBeenCalledWith('sub_old', {invoice_now: true, prorate: false});
      expect(queueMock.queueCardVerification).not.toHaveBeenCalled();
    });

    it('cancels the surplus subscription of a second checkout for the same switch', async () => {
      const project = await factories.createProject();
      await prisma.project.update({where: {id: project.id}, data: {customer: 'cus_a', subscription: 'sub_won'}});

      await StripeEventService.handle(
        event(
          'checkout.session.completed',
          checkout(project.id, {subscription: 'sub_late', metadata: {replacesSubscription: 'sub_old'}}),
        ),
      );

      expect((await prisma.project.findUniqueOrThrow({where: {id: project.id}})).subscription).toBe('sub_won');
      expect(stripeMock.subscriptions.cancel).toHaveBeenCalledTimes(1);
      expect(stripeMock.subscriptions.cancel).toHaveBeenCalledWith('sub_late', undefined);
    });
  });

  describe('invoices', () => {
    it('ignores the card verification invoice', async () => {
      const project = await factories.createProject();
      await prisma.project.update({
        where: {id: project.id},
        data: {customer: 'cus_paid', disabled: true, disabledReason: 'PAYMENT_FAILED'},
      });

      await StripeEventService.handle(
        event('invoice.paid', {customer: 'cus_paid', metadata: {plunk_purpose: 'card_verification'}}),
      );

      expect((await prisma.project.findUniqueOrThrow({where: {id: project.id}})).disabled).toBe(true);
    });

    it('resumes a project paused for payment once nothing is owed', async () => {
      const project = await factories.createProject();
      await prisma.project.update({
        where: {id: project.id},
        data: {customer: 'cus_paid', disabled: true, disabledReason: 'PAYMENT_FAILED'},
      });

      await StripeEventService.handle(event('invoice.paid', {customer: 'cus_paid', metadata: {}}));

      expect((await prisma.project.findUniqueOrThrow({where: {id: project.id}})).disabled).toBe(false);
    });

    it('pauses a project on a failed renewal, but not on a first payment attempt', async () => {
      const project = await factories.createProject();
      await prisma.project.update({where: {id: project.id}, data: {customer: 'cus_late'}});

      await StripeEventService.handle(
        event('invoice.payment_failed', {customer: 'cus_late', billing_reason: 'subscription_create'}),
      );
      expect((await prisma.project.findUniqueOrThrow({where: {id: project.id}})).disabled).toBe(false);

      await StripeEventService.handle(
        event('invoice.payment_failed', {customer: 'cus_late', billing_reason: 'subscription_cycle'}),
      );
      const paused = await prisma.project.findUniqueOrThrow({where: {id: project.id}});
      expect(paused).toMatchObject({disabled: true, disabledReason: 'PAYMENT_FAILED'});
    });
  });

  it('clears a deleted subscription from its project', async () => {
    const project = await factories.createProject();
    await prisma.project.update({where: {id: project.id}, data: {subscription: 'sub_gone'}});

    await StripeEventService.handle(event('customer.subscription.deleted', {id: 'sub_gone'}));

    expect((await prisma.project.findUniqueOrThrow({where: {id: project.id}})).subscription).toBeNull();
  });

  it('blocks the card and the email on Radar even when the refund fails', async () => {
    stripeMock.charges.retrieve.mockResolvedValue({
      payment_method_details: {card: {fingerprint: 'fp_bad'}},
      billing_details: {email: 'fraud@example.test'},
    });
    stripeMock.refunds.create.mockRejectedValue(new Error('already refunded'));
    stripeMock.radar.valueLists.list.mockImplementation(async ({alias}: {alias: string}) => ({
      data: alias === 'blocked_emails' ? [{id: 'rsl_emails'}] : [],
    }));
    stripeMock.radar.valueLists.create.mockResolvedValue({id: 'rsl_cards'});

    await StripeEventService.handle(
      event('radar.early_fraud_warning.created', {charge: 'ch_1', fraud_type: 'made_with_stolen_card'}),
    );

    expect(stripeMock.radar.valueListItems.create).toHaveBeenCalledWith({value_list: 'rsl_cards', value: 'fp_bad'});
    expect(stripeMock.radar.valueListItems.create).toHaveBeenCalledWith({
      value_list: 'rsl_emails',
      value: 'fraud@example.test',
    });
  });
});

describe('BillingService.cancelSubscription', () => {
  it('leaves an already-cancelled subscription alone, so a retry cannot fail on it', async () => {
    stripeMock.subscriptions.retrieve.mockResolvedValue({id: 'sub_done', status: 'canceled'});

    await BillingService.cancelSubscription('sub_done', {billUsage: true});

    expect(stripeMock.subscriptions.cancel).not.toHaveBeenCalled();
  });

  it('treats a subscription Stripe no longer has as cancelled, so deleting its project can finish', async () => {
    stripeMock.subscriptions.retrieve.mockRejectedValue(
      Object.assign(new Error('No such subscription'), {code: 'resource_missing'}),
    );

    await expect(BillingService.cancelSubscription('sub_gone', {billUsage: true})).resolves.toBeUndefined();
    expect(stripeMock.subscriptions.cancel).not.toHaveBeenCalled();
  });

  it('still fails on any other Stripe error', async () => {
    stripeMock.subscriptions.retrieve.mockRejectedValue(Object.assign(new Error('Rate limited'), {code: 'rate_limit'}));

    await expect(BillingService.cancelSubscription('sub_busy', {billUsage: true})).rejects.toThrow('Rate limited');
  });
});
