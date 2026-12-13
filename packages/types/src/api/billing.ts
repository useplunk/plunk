export interface CategoryUsage {
  limit: number | null; // null = unlimited
  usage: number;
  percentage: number; // 0-100
  isWarning: boolean; // true if >= 80%
  isBlocked: boolean; // true if >= 100%
}

export interface BillingLimitsResponse {
  workflows: CategoryUsage;
  campaigns: CategoryUsage;
  transactional: CategoryUsage;
  inbound: CategoryUsage;
  currency: string | null;
}

export interface LimitCheckResult {
  allowed: boolean;
  warning: boolean; // true if >= 80% but < 100%
  usage: number;
  limit: number | null;
  percentage: number;
  message?: string;
}

export interface UpcomingInvoice {
  amountDue: number;
  currency: string;
  periodStart: string;
  periodEnd: string;
  subtotal: number;
  total: number;
}

export interface AccountCredits {
  balance: number;
  hasCredits: boolean;
  creditAmount: number;
  currency: string;
}

/** GET /users/@me/projects/:id/billing-consumption */
export interface BillingConsumption {
  period: {start: string; end: string};
  usage: {total: number};
  credits: AccountCredits | null;
  upcomingInvoice: UpcomingInvoice | null;
}

export interface BillingInvoice {
  id: string;
  number: string | null;
  status: string | null;
  amountDue: number;
  amountPaid: number;
  currency: string;
  created: string;
  periodStart: string | null;
  periodEnd: string | null;
  hostedInvoiceUrl?: string | null;
  invoicePdf?: string | null;
  subtotal: number;
  total: number;
  paid: boolean;
}

export interface UnpaidInvoice {
  id: string;
  number: string | null;
  amountDue: number;
  currency: string;
  dueDate: string | null;
  hostedInvoiceUrl?: string | null;
}

/** GET /users/@me/projects/:id/billing-invoices */
export interface BillingInvoices {
  invoices: BillingInvoice[];
  hasUnpaidInvoices: boolean;
  unpaidInvoices: UnpaidInvoice[];
}
