import {Code2, FileText, KeyRound, Mail, Search, Shield, ShieldAlert, ShieldCheck} from 'lucide-react';
import type React from 'react';

export interface ToolInfo {
  name: string;
  slug: string;
  description: string;
  icon: React.ElementType;
}

/** Every tool, in the order the index lists them. */
export const TOOLS = [
  {
    name: 'SPF checker',
    slug: 'spf-checker',
    description: 'Look up and validate a domain’s SPF record.',
    icon: Shield,
  },
  {
    name: 'DKIM checker',
    slug: 'dkim-checker',
    description: 'Find a DKIM key by selector and check it is valid.',
    icon: KeyRound,
  },
  {
    name: 'DMARC checker',
    slug: 'dmarc-checker',
    description: 'Check a DMARC policy and how close it is to enforcement.',
    icon: ShieldCheck,
  },
  {
    name: 'MX record checker',
    slug: 'mx-checker',
    description: 'See which servers receive mail for a domain.',
    icon: Mail,
  },
  {
    name: 'Email headers analyzer',
    slug: 'email-headers',
    description: 'Trace a message’s route and authentication results.',
    icon: FileText,
  },
  {
    name: 'Spam checker',
    slug: 'spam-checker',
    description: 'Test a subject and body for spam triggers.',
    icon: ShieldAlert,
  },
  {
    name: 'Email verification',
    slug: 'verify-email',
    description: 'Check an address for typos, MX records and disposable domains.',
    icon: Search,
  },
  {
    name: 'Markdown to email',
    slug: 'markdown-to-email',
    description: 'Turn rich text into email-safe HTML.',
    icon: Code2,
  },
] as const satisfies ToolInfo[];

export type ToolSlug = (typeof TOOLS)[number]['slug'];

export function getTool(slug: ToolSlug): ToolInfo {
  return TOOLS.find(tool => tool.slug === slug)!;
}
