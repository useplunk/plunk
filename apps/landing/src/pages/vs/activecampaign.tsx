import React from 'react';

import {ComparisonPage} from '../../components';
import type {Comparison} from '../../components';

const comparison: Comparison = {
  slug: 'activecampaign',
  name: 'ActiveCampaign',
  seo: {
    title: 'ActiveCampaign Alternative: Open-Source & Affordable | Plunk',
    description:
      'ActiveCampaign prices by contacts and sells transactional email as an add-on. Plunk charges €0.001 per email for every kind, with workflows included. Open source.',
    ogTitle: 'ActiveCampaign Alternative: Open-Source & Affordable | Plunk',
    ogDescription:
      'ActiveCampaign prices by contacts. Plunk charges €0.001 per email, with transactional email and workflows included.',
    ogImageTitle: 'ActiveCampaign Alternative: Open-Source & Affordable',
  },
  headline: (
    <>
      The ActiveCampaign alternative
      <br />
      without the CRM
    </>
  ),
  summary:
    'ActiveCampaign is a marketing and sales platform with a CRM, lead scoring and sales automation. Plunk does the email part, with campaigns and workflows included, and charges per email instead of by tier.',
  differences: [
    {
      kind: 'workflows',
      title: 'Email automation without a CRM',
      copy: 'Build sequences with triggers, delays and conditions. There is no CRM to configure before you send your first email.',
    },
    {
      kind: 'pricing',
      title: 'Every feature, no tiers',
      copy: 'Plunk bills per email with all automation included. ActiveCampaign prices plans by contacts and caps automation on its entry plan.',
    },
    {
      kind: 'ownership',
      title: 'Open source and self-hostable',
      copy: 'Plunk is AGPL-3.0 licensed and runs on your own servers with Docker. ActiveCampaign is cloud-only.',
    },
  ],
  choosePlunk: [
    'You want email automation without a CRM attached',
    'You want to pay per email instead of a monthly tier',
    'You want open source, with the option to self-host',
  ],
  chooseThem: [
    'You need a CRM with sales pipelines and lead scoring',
    'You want SMS marketing and machine learning features in one tool',
    'Your marketing and sales teams work from the same platform',
  ],
  // Competitor column checked on activecampaign.com/pricing, 2026-12-21.
  table: [
    {feature: 'Priced by', plunk: 'Emails sent', competitor: 'Contacts'},
    {feature: 'Open source', plunk: true, competitor: false},
    {feature: 'Self-hostable', plunk: true, competitor: false},
    {feature: 'Transactional emails', plunk: true, competitor: 'Paid add-on'},
    {feature: 'Marketing campaigns', plunk: true, competitor: true},
    {feature: 'Workflow automation', plunk: true, competitor: true},
    {feature: 'CRM', plunk: false, competitor: true},
    {feature: 'Sales automation', plunk: false, competitor: 'Plus plan and up'},
  ],
  faqs: [
    {
      question: 'When should I choose ActiveCampaign over Plunk?',
      answer:
        'Choose ActiveCampaign if your sales team needs a CRM and sales automation next to email. Choose Plunk if you send email from your product: transactional email, campaigns and workflows at €0.001 per email, with no price per contact.',
    },
    {
      question: 'What is the price difference between Plunk and ActiveCampaign?',
      answer:
        'ActiveCampaign prices plans by contact count, and its entry plan limits how many actions an automation can have. Plunk uses pay-as-you-go pricing: you only pay for emails sent, with every automation feature included.',
    },
    {
      question: "Can Plunk match ActiveCampaign's automation capabilities?",
      answer:
        'For email automation, yes. Plunk supports workflow automation, event-based triggers, and audience segmentation just like ActiveCampaign. The difference is Plunk focuses purely on email, while ActiveCampaign includes CRM, sales automation, and ML-powered recommendations. If you need email automation without sales/CRM features, Plunk delivers the same capability with simpler implementation.',
    },
    {
      question: 'Is migration from ActiveCampaign to Plunk difficult?',
      answer:
        "It depends on your ActiveCampaign usage. If you're primarily using email automation and campaigns, migration is straightforward: export contacts, recreate workflows, and integrate Plunk's API. If you heavily rely on CRM, lead scoring, or sales automation, you'll need separate tools for those features. Most developers migrate in a day or less.",
    },
    {
      question: 'What ActiveCampaign features does Plunk not have?',
      answer:
        "Plunk focuses on email, so it has no CRM, sales pipelines or sales automation. If your team works in those every day, ActiveCampaign fits better.",
    },
  ],
  cta: {title: 'Email automation without paying for a CRM.'},
};

export default function ActiveCampaignComparison() {
  return <ComparisonPage comparison={comparison} />;
}
