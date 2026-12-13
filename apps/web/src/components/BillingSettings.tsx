import {zodResolver} from '@hookform/resolvers/zod';
import {BillingLimitSchemas} from '@plunk/shared';
import type {BillingInvoice, BillingLimitsResponse, CategoryUsage} from '@plunk/types';
import {Badge, Button, cn, Input, Skeleton} from '@plunk/ui';
import {Ban, CircleAlert, CircleCheck, CreditCard, Download, ExternalLink, Receipt, RefreshCw, TriangleAlert} from 'lucide-react';
import type {ReactNode} from 'react';
import {useEffect, useState} from 'react';
import {useForm} from 'react-hook-form';
import {toast} from 'sonner';
import type {z} from 'zod';

import {formatCount} from '../lib/format';
import {useBillingConsumption} from '../lib/hooks/useBillingConsumption';
import {useBillingInvoices} from '../lib/hooks/useBillingInvoices';
import {useBillingLimits} from '../lib/hooks/useBillingLimits';
import {errorText, network} from '../lib/network';

type Tone = 'healthy' | 'neutral' | 'warning' | 'critical';

const TILE: Record<Tone, string> = {
  healthy: 'bg-green-50 text-green-600',
  neutral: 'bg-neutral-100 text-neutral-600',
  warning: 'bg-amber-50 text-amber-600',
  critical: 'bg-red-50 text-red-600',
};

const FILL = {healthy: 'bg-neutral-900', warning: 'bg-amber-500', critical: 'bg-red-600'} as const;

const CATEGORIES = [
  {key: 'transactional', label: 'Transactional'},
  {key: 'campaigns', label: 'Campaigns'},
  {key: 'workflows', label: 'Workflows'},
  {key: 'inbound', label: 'Inbound'},
] as const;

type CategoryKey = (typeof CATEGORIES)[number]['key'];
type LimitsFormValues = z.infer<typeof BillingLimitSchemas.update>;

/** €0.001 per email, in cents. */
const CENTS_PER_EMAIL = 0.1;

function money(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {style: 'currency', currency: currency.toUpperCase()}).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}

function day(date: string | Date, timeZone?: 'UTC'): string {
  return new Date(date).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone});
}

/**
 * A Stripe period as dates. Its boundaries sit at midnight UTC and the end is exclusive (the next
 * period's first moment), so it's shown in UTC, ending the second before.
 */
function stripePeriod(start: string, end: string): string {
  return `${day(start, 'UTC')} – ${day(new Date(new Date(end).getTime() - 1000), 'UTC')}`;
}

/** Monthly limits and the free allowance run per calendar month. */
function nextReset(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 1);
}

function level(usage: CategoryUsage): keyof typeof FILL {
  if (usage.isBlocked) return 'critical';
  if (usage.isWarning) return 'warning';
  return 'healthy';
}

interface BillingSettingsProps {
  projectId: string;
  subscribed: boolean;
  /** Why sending is paused for billing, when it is. */
  pausedReason?: string;
  /** The subscription is on an outdated price; checking out again replaces it. */
  updateRequired: boolean;
  busy: boolean;
  onStartSubscription: () => void;
  onManageBilling: () => void;
  /** Success or error from the actions above, rendered under the verdict. */
  notice?: ReactNode;
}

/** Settings → Billing: a verdict with the one action that matters, this month's usage, then invoices. */
export function BillingSettings(props: BillingSettingsProps) {
  const {projectId, subscribed, busy, onManageBilling, notice} = props;
  const limits = useBillingLimits(projectId, true);
  const invoices = useBillingInvoices(projectId, subscribed);

  return (
    <section className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm">
      <Verdict {...props} limits={limits.limitsData} unpaid={invoices.invoicesData?.unpaidInvoices ?? []} />
      {notice && <div className="px-6 pb-5">{notice}</div>}

      <Usage
        projectId={projectId}
        subscribed={subscribed}
        limits={limits.limitsData}
        failed={!!limits.error && !limits.limitsData}
        onSaved={() => void limits.mutate()}
      />

      {subscribed && (
        <Invoices
          invoices={invoices.invoicesData?.invoices}
          failed={!!invoices.error && !invoices.invoicesData}
          busy={busy}
          onManageBilling={onManageBilling}
        />
      )}

      {!subscribed && (
        <p className="border-t border-neutral-200 px-6 py-4 text-xs text-pretty text-neutral-500">
          Subscribing places a {money(200, 'eur')} charge on your card, credited back in full to your usage. It confirms
          the card accepts automatic monthly billing: prepaid, virtual and single-use cards often refuse it later.
        </p>
      )}

    </section>
  );
}

function Verdict({
  subscribed,
  pausedReason,
  updateRequired,
  busy,
  onStartSubscription,
  onManageBilling,
  limits,
  unpaid,
}: BillingSettingsProps & {limits?: BillingLimitsResponse; unpaid: {amountDue: number; currency: string; hostedInvoiceUrl?: string | null}[]}) {
  const reset = day(nextReset());
  const blocked = limits ? CATEGORIES.filter(c => limits[c.key].isBlocked) : [];
  const warned = limits ? CATEGORIES.filter(c => limits[c.key].isWarning && !limits[c.key].isBlocked) : [];
  const free = limits?.workflows;
  const subscribe = (
    <Button onClick={onStartSubscription} disabled={busy}>
      {busy ? 'Opening checkout…' : 'Start subscription'}
    </Button>
  );
  const manage = (variant: 'default' | 'outline' = 'outline') => (
    <Button variant={variant} onClick={onManageBilling} disabled={busy}>
      {busy ? 'Opening…' : 'Manage billing'}
      <ExternalLink />
    </Button>
  );

  let tone: Tone;
  let icon = CircleCheck;
  let title: string;
  let body: ReactNode;
  let actions: ReactNode;

  if (pausedReason) {
    [tone, icon, title, body] = ['critical', Ban, 'Sending paused: update your card', pausedReason];
    actions = (
      <Button onClick={onManageBilling} disabled={busy}>
        {busy ? 'Opening…' : 'Update card'}
        <ExternalLink />
      </Button>
    );
  } else if (subscribed && unpaid.length > 0) {
    const due = unpaid.reduce((sum, invoice) => sum + invoice.amountDue, 0);
    const url = unpaid[0]?.hostedInvoiceUrl;
    [tone, icon] = ['critical', CircleAlert];
    title = unpaid.length === 1 ? 'An invoice is unpaid' : `${unpaid.length} invoices are unpaid`;
    body = `${money(due, unpaid[0]?.currency ?? 'eur')} is due. Pay it to keep sending.`;
    actions = (
      <>
        {url && (
          <Button onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>
            Pay now
            <ExternalLink />
          </Button>
        )}
        {manage()}
      </>
    );
  } else if (subscribed && updateRequired) {
    [tone, icon, title] = ['neutral', RefreshCw, 'Update your billing'];
    body =
      'Plunk now bills everyone in euros, at €0.001 per email. Your card can still pay in its own currency. Usage so far is billed on your current subscription when you switch.';
    actions = (
      <>
        <Button onClick={onStartSubscription} disabled={busy}>
          {busy ? 'Opening checkout…' : 'Update billing'}
        </Button>
        {manage()}
      </>
    );
  } else if (!subscribed) {
    if (free?.isBlocked) {
      [tone, icon, title] = ['critical', Ban, 'Free limit reached'];
      body = `You’ve sent ${formatCount(free.usage)} of this month’s ${formatCount(free.limit ?? 0)} free emails, so sending is paused until ${reset}. Subscribe to keep sending at €0.001 per email.`;
    } else if (free?.isWarning) {
      [tone, icon, title] = ['warning', TriangleAlert, 'Close to the free limit'];
      body = `${formatCount(free.usage)} of this month’s ${formatCount(free.limit ?? 0)} free emails sent. Sending pauses at the limit until ${reset}; subscribe to send more at €0.001 per email.`;
    } else {
      [tone, icon, title] = ['neutral', CreditCard, 'Free plan'];
      body = '1,000 emails a month, free. Subscribe to send more at €0.001 per email, with no monthly fee.';
    }
    actions = subscribe;
  } else if (blocked.length > 0) {
    [tone, icon, title] = ['critical', Ban, 'A monthly limit was reached'];
    body = `${list(blocked.map(c => c.label))} ${blocked.length === 1 ? 'is' : 'are'} paused until ${reset}, at the limit you set. Raise it below to keep sending.`;
    actions = manage();
  } else if (warned.length > 0) {
    [tone, icon, title] = ['warning', TriangleAlert, 'Close to a monthly limit'];
    body = `${list(warned.map(c => c.label))} passed 80% of the limit you set. Sending stops at the limit until ${reset}.`;
    actions = manage();
  } else {
    [tone, icon, title] = ['healthy', CircleCheck, 'Subscription active'];
    body = '€0.001 per email, billed monthly. Change your card or billing details under Manage billing.';
    actions = manage();
  }

  const Icon = icon;
  return (
    <header className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span aria-hidden className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', TILE[tone])}>
          <Icon className="h-5 w-5" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-balance text-neutral-900">{title}</h2>
          <p className="mt-0.5 max-w-prose text-sm text-pretty text-neutral-500">{body}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">{actions}</div>
    </header>
  );
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function Meter({usage}: {usage: CategoryUsage}) {
  if (usage.limit === null) return null;
  const width = usage.usage > 0 ? `max(4px, ${Math.min(100, usage.percentage)}%)` : '0px';
  return (
    <div aria-hidden className="h-1.5 rounded-full bg-neutral-100">
      <div
        className={cn('h-full rounded-full transition-[width] duration-500 ease-out', FILL[level(usage)])}
        style={{width}}
      />
    </div>
  );
}

function Usage({
  projectId,
  subscribed,
  limits,
  failed,
  onSaved,
}: {
  projectId: string;
  subscribed: boolean;
  limits?: BillingLimitsResponse;
  failed: boolean;
  onSaved: () => void;
}) {
  const {consumptionData} = useBillingConsumption(projectId, subscribed);
  // Limits and the free allowance run per calendar month; consumption's own period is "month start to now".
  const now = new Date();
  const range = `${day(new Date(now.getFullYear(), now.getMonth(), 1))} – ${day(new Date(now.getFullYear(), now.getMonth() + 1, 0))}`;

  return (
    <div className="border-t border-neutral-200 px-6 pt-5 pb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="text-sm font-medium text-neutral-900">This month</h3>
        <p className="text-xs text-neutral-500 tabular-nums">{range}</p>
      </div>

      {failed ? (
        <p className="mt-2 text-sm text-neutral-500">Couldn’t load your usage. Refresh the page to try again.</p>
      ) : !limits ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-1.5 w-full rounded-full" />
        </div>
      ) : !subscribed ? (
        <FreeUsage usage={limits.workflows} />
      ) : (
        <PaidUsage projectId={projectId} limits={limits} consumption={consumptionData} onSaved={onSaved} />
      )}
    </div>
  );
}

function FreeUsage({usage}: {usage: CategoryUsage}) {
  const tone = level(usage);
  return (
    <div className="mt-3">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span
          className={cn(
            'text-2xl font-semibold tracking-tight tabular-nums',
            tone === 'critical' ? 'text-red-700' : tone === 'warning' ? 'text-amber-700' : 'text-neutral-900',
          )}
        >
          {formatCount(usage.usage)}
        </span>
        <span className="text-sm text-neutral-500 tabular-nums">of {formatCount(usage.limit ?? 0)} free emails</span>
      </p>
      <div className="mt-3">
        <Meter usage={usage} />
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        Every email counts: transactional, campaigns, workflows and inbound. Resets on {day(nextReset())}.
      </p>
    </div>
  );
}

function PaidUsage({
  projectId,
  limits,
  consumption,
  onSaved,
}: {
  projectId: string;
  limits: BillingLimitsResponse;
  consumption: ReturnType<typeof useBillingConsumption>['consumptionData'];
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const currency = limits.currency ?? consumption?.upcomingInvoice?.currency ?? 'eur';
  const total = CATEGORIES.reduce((sum, c) => sum + limits[c.key].usage, 0);
  const invoice = consumption?.upcomingInvoice;
  const credits = consumption?.credits?.hasCredits ? consumption.credits : null;

  const values = (): LimitsFormValues => ({
    workflows: limits.workflows.limit,
    campaigns: limits.campaigns.limit,
    transactional: limits.transactional.limit,
    inbound: limits.inbound.limit,
  });
  const form = useForm<LimitsFormValues>({resolver: zodResolver(BillingLimitSchemas.update), defaultValues: values()});
  useEffect(() => {
    if (!editing) form.reset(values());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset to the saved limits whenever they change outside editing
  }, [limits, editing]);

  const save = form.handleSubmit(async submitted => {
    try {
      await network.fetch<BillingLimitsResponse, typeof BillingLimitSchemas.update>(
        'PUT',
        `/users/@me/projects/${projectId}/billing-limits`,
        submitted,
      );
      onSaved();
      setEditing(false);
      toast.success('Limits saved');
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t save your limits. Try again.'));
    }
  });

  return (
    <form onSubmit={save}>
      <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
        <Figure label="Emails sent" value={formatCount(total)} />
        {invoice && (
          <Figure
            label="Estimated bill"
            value={money(invoice.amountDue, invoice.currency)}
            detail={credits ? `After ${money(credits.creditAmount, credits.currency)} in credits` : `Charged after ${day(invoice.periodEnd, 'UTC')}`}
          />
        )}
      </dl>

      <div className="mt-5 overflow-hidden rounded-lg border border-neutral-200">
        <div
          aria-hidden
          className="grid grid-cols-[minmax(0,1fr)_4.5rem_5.5rem] items-center gap-x-4 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-xs font-medium text-neutral-500 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_5.5rem_8rem]"
        >
          <span>Category</span>
          <span className="hidden sm:block" />
          <span className="text-right">Sent</span>
          <span className="text-right">Monthly limit</span>
        </div>
        <ul className="divide-y divide-neutral-100">
          {CATEGORIES.map(({key, label}) => (
            <CategoryRow
              key={key}
              name={key}
              label={label}
              usage={limits[key]}
              currency={currency}
              editing={editing}
              register={form.register}
              error={form.formState.errors[key]?.message}
            />
          ))}
        </ul>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-neutral-500">
          {editing ? 'Leave a limit empty for no limit.' : 'Sending in a category stops at its limit until the 1st.'}
        </p>
        {editing ? (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? 'Saving…' : 'Save limits'}
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
            Edit limits
          </Button>
        )}
      </div>
    </form>
  );
}

function Figure({label, value, detail}: {label: string; value: string; detail?: string}) {
  return (
    <div>
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd>
        <span className="block text-2xl font-semibold tracking-tight text-neutral-900 tabular-nums">{value}</span>
        {detail && <span className="block text-xs text-neutral-500">{detail}</span>}
      </dd>
    </div>
  );
}

function CategoryRow({
  name,
  label,
  usage,
  currency,
  editing,
  register,
  error,
}: {
  name: CategoryKey;
  label: string;
  usage: CategoryUsage;
  currency: string;
  editing: boolean;
  register: ReturnType<typeof useForm<LimitsFormValues>>['register'];
  error?: string;
}) {
  const tone = level(usage);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_4.5rem_5.5rem] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_5.5rem_8rem]">
      <span className="text-sm font-medium text-neutral-900">{label}</span>
      <span className="col-span-3 row-start-2 sm:col-span-1 sm:row-start-auto">
        <Meter usage={usage} />
      </span>
      <span className="text-right">
        <span
          className={cn(
            'block text-sm tabular-nums',
            tone === 'critical' ? 'text-red-700' : tone === 'warning' ? 'text-amber-700' : 'text-neutral-900',
          )}
        >
          {formatCount(usage.usage)}
        </span>
        <span className="block text-xs text-neutral-500 tabular-nums">{money(usage.usage * CENTS_PER_EMAIL, currency)}</span>
      </span>
      <span className="text-right">
        {editing ? (
          <>
            <label className="sr-only" htmlFor={`limit-${name}`}>
              {label} monthly limit
            </label>
            <Input
              id={`limit-${name}`}
              type="number"
              min={0}
              inputMode="numeric"
              placeholder="No limit"
              className="h-8 text-right tabular-nums"
              aria-invalid={!!error}
              {...register(name, {setValueAs: value => (value === '' || value === null ? null : Number(value))})}
            />
            {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
          </>
        ) : (
          <>
            <span className="block text-sm text-neutral-900 tabular-nums">
              {usage.limit === null ? 'No limit' : formatCount(usage.limit)}
            </span>
            {usage.limit !== null && (
              <span className="block text-xs text-neutral-500 tabular-nums">
                {money(usage.limit * CENTS_PER_EMAIL, currency)}
              </span>
            )}
          </>
        )}
      </span>
    </li>
  );
}

function Invoices({
  invoices,
  failed,
  busy,
  onManageBilling,
}: {
  invoices?: BillingInvoice[];
  failed: boolean;
  busy: boolean;
  onManageBilling: () => void;
}) {
  const recent = invoices?.slice(0, 5) ?? [];
  return (
    <div className="border-t border-neutral-200 px-6 pt-5 pb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="text-sm font-medium text-neutral-900">Invoices</h3>
        {invoices && invoices.length > 0 && (
          <button
            type="button"
            onClick={onManageBilling}
            disabled={busy}
            className="cursor-pointer text-xs font-medium text-neutral-500 underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900 hover:decoration-neutral-900 disabled:cursor-default disabled:opacity-50"
          >
            All invoices
          </button>
        )}
      </div>

      {failed ? (
        <p className="mt-2 text-sm text-neutral-500">Couldn’t load your invoices. Refresh the page to try again.</p>
      ) : !invoices ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : recent.length === 0 ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-neutral-500">
          <Receipt aria-hidden className="h-4 w-4 shrink-0" />
          Your first invoice arrives at the end of this billing period.
        </p>
      ) : (
        <ul className="-mx-3 mt-2">
          {recent.map(invoice => (
            <InvoiceRow key={invoice.id} invoice={invoice} />
          ))}
        </ul>
      )}
    </div>
  );
}

function invoiceStatus(invoice: BillingInvoice): ReactNode {
  if (invoice.paid || invoice.status === 'paid' || (invoice.amountDue === 0 && invoice.status !== 'draft')) {
    return <Badge variant="success">Paid</Badge>;
  }
  switch (invoice.status) {
    case 'open':
      return <Badge variant="warning">Unpaid</Badge>;
    case 'uncollectible':
      return <Badge variant="destructive">Uncollectible</Badge>;
    case 'draft':
      return <Badge variant="neutral">Draft</Badge>;
    case 'void':
      return <Badge variant="neutral">Void</Badge>;
    default:
      return <Badge variant="neutral">{invoice.status}</Badge>;
  }
}

function InvoiceRow({invoice}: {invoice: BillingInvoice}) {
  const paid = invoice.paid || invoice.status === 'paid';
  const amount = paid ? invoice.amountPaid : invoice.amountDue || invoice.total;
  const period =
    invoice.periodStart && invoice.periodEnd ? stripePeriod(invoice.periodStart, invoice.periodEnd) : day(invoice.created);

  return (
    <li className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-neutral-50 sm:gap-4">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-neutral-900">{period}</span>
        <span className="block truncate text-xs text-neutral-500">{invoice.number ?? `Invoice ${invoice.id.slice(-8)}`}</span>
      </span>
      {invoiceStatus(invoice)}
      <span className="text-right text-sm text-neutral-900 tabular-nums sm:w-20">{money(amount, invoice.currency)}</span>
      <span className="flex justify-end sm:w-16 sm:gap-1">
        {invoice.hostedInvoiceUrl && (
          <a
            href={invoice.hostedInvoiceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View invoice ${invoice.number ?? ''}`}
            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
        {invoice.invoicePdf && (
          <a
            href={invoice.invoicePdf}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Download invoice ${invoice.number ?? ''} as PDF`}
            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:outline-none"
          >
            <Download className="h-4 w-4" />
          </a>
        )}
      </span>
    </li>
  );
}
