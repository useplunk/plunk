import {resend} from './resend';
import {sendgrid} from './sendgrid';
import {mailgun} from './mailgun';
import {mailchimp} from './mailchimp';
import {postmark} from './postmark';
import {customerio} from './customerio';
import {loops} from './loops';
import {brevo} from './brevo';
import {convertkit} from './convertkit';
import {activecampaign} from './activecampaign';
import {mailerlite} from './mailerlite';
import {klaviyo} from './klaviyo';
import {bento} from './bento';
import {mailjet} from './mailjet';
import {buttondown} from './buttondown';
import {amazonSes} from './amazon-ses';
import {usesend} from './usesend';

export type {Comparison} from './types';

/** Every /vs page, in the order the index and the cross-links list them. */
export const COMPARISONS = [
  resend,
  sendgrid,
  mailgun,
  mailchimp,
  postmark,
  customerio,
  loops,
  brevo,
  convertkit,
  activecampaign,
  mailerlite,
  klaviyo,
  bento,
  mailjet,
  buttondown,
  amazonSes,
  usesend,
];

export const getComparison = (slug: string) => COMPARISONS.find(comparison => comparison.slug === slug);

/** The name a visitor scans a list for: the current name, and the old one when the tool was renamed. */
export const listName = (comparison: {name: string; formerly?: string}) =>
  comparison.formerly ? `${comparison.name} (${comparison.formerly})` : comparison.name;
