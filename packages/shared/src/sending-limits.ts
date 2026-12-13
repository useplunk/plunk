/**
 * The 7-day bounce and complaint rates (in percent) that customers see in the dashboard and the API
 * enforces: a warning at the first, and the project can be disabled at the second. Below `minEmails`
 * a rate means too little to act on.
 *
 * SecurityService has more rules than these, such as stricter ones for new projects, which aren't shown.
 */
export const SENDING_LIMITS = {
  minEmails: 100,
  bounceRate: {warning: 5, critical: 10},
  complaintRate: {warning: 0.075, critical: 0.15},
} as const;
