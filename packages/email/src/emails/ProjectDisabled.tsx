import {Heading, Link, Section, Text} from '@react-email/components';
import * as React from 'react';
import type {DetailRow} from '../common/Details';
import {Details} from '../common/Details';
import {EmailLayout} from '../common/EmailLayout';
import {Footer} from '../common/Footer';
import {Header} from '../common/Header';

interface ProjectDisabledRates {
  total: number;
  bounces: number;
  complaints: number;
  bounceRate: number;
  complaintRate: number;
}

interface ProjectDisabledEmailProps {
  projectName: string;
  projectId: string;
  /**
   * `reputation`: bounce/complaint rates the user can see in their dashboard, so we say so.
   * `phishing` and `cold_outreach`: content flagged by automated screening. Names the rule,
   * says the decision was automated and offers a human review, as the Terms (section 5.3)
   * and the EU Digital Services Act (Art. 17) require. Never describe how detection works.
   */
  reason?: 'reputation' | 'phishing' | 'cold_outreach';
  // Which metrics crossed a critical threshold. Only used for `reputation`.
  metrics?: ('bounce' | 'complaint')[];
  sevenDay?: ProjectDisabledRates;
  allTime?: ProjectDisabledRates;
  dashboardUrl?: string;
  landingUrl?: string;
}

const METRIC_COPY = {
  bounce: {
    label: 'Bounce rate',
    noun: 'bounces',
    rate: (r: ProjectDisabledRates) => `${r.bounceRate.toFixed(2)}%`,
    count: (r: ProjectDisabledRates) => r.bounces,
  },
  complaint: {
    label: 'Complaint rate',
    noun: 'complaints',
    rate: (r: ProjectDisabledRates) => `${r.complaintRate.toFixed(3)}%`,
    count: (r: ProjectDisabledRates) => r.complaints,
  },
} as const;

const POLICY_COPY = {
  phishing: {
    flagged: 'likely phishing or fraud',
    section: '4.3',
    check:
      'Review the emails this project sent recently and the links in them, in particular any that ask recipients to sign in, pay or confirm account details.',
  },
  cold_outreach: {
    flagged: 'cold email, sent to people who had not asked to hear from you',
    section: '4.1',
    check:
      'Send only to people who signed up for your email or are your customers. Lists that were bought, rented, scraped or shared are not allowed.',
  },
} as const;

function rateRow(period: string, metric: 'bounce' | 'complaint', rates: ProjectDisabledRates): DetailRow {
  const copy = METRIC_COPY[metric];
  return {
    label: `${copy.label}, ${period}`,
    value: `${copy.rate(rates)} (${copy.count(rates).toLocaleString()} of ${rates.total.toLocaleString()})`,
  };
}

export function ProjectDisabledEmail({
  projectName = 'My Project',
  projectId = 'proj_example123',
  reason = 'phishing',
  metrics = ['bounce'],
  sevenDay = {total: 1200, bounces: 96, complaints: 1, bounceRate: 8, complaintRate: 0.083},
  allTime = {total: 5400, bounces: 162, complaints: 2, bounceRate: 3, complaintRate: 0.037},
  dashboardUrl = 'https://next-app.useplunk.com',
  landingUrl = 'https://www.useplunk.com',
}: ProjectDisabledEmailProps) {
  if (reason === 'reputation') {
    const metricNouns = metrics.map(m => METRIC_COPY[m].noun).join(' and ');

    return (
      <EmailLayout>
        <Header />

        <Section className="px-8 pb-10 pt-10">
          <Heading className="mb-2 mt-0 text-2xl font-semibold tracking-tight text-gray-900">Project disabled</Heading>

          <Text className="mb-8 mt-0 text-base leading-relaxed text-gray-600">
            Your project <strong className="font-medium text-gray-900">{projectName}</strong> has been automatically
            disabled because it received too many {metricNouns}. All scheduled campaigns and workflows have been
            cancelled.
          </Text>

          <Details
            rows={metrics.flatMap(metric => [
              rateRow('last 7 days', metric, sevenDay),
              rateRow('all time', metric, allTime),
            ])}
          />

          <Text className="mb-8 mt-0 text-sm leading-relaxed text-gray-600">
            High bounce and complaint rates harm deliverability for every sender on our platform, so we pause sending
            when they get too high. You can follow these numbers on the security tab of your project settings.
          </Text>

          <Heading className="mb-4 mt-0 text-lg font-semibold text-gray-900">How to restore your project</Heading>

          <Section className="mb-8">
            {metrics.includes('bounce') && (
              <Section className="mb-3">
                <Text className="mb-1 mt-0 text-sm font-medium text-gray-900">Clean your contact list</Text>
                <Text className="mb-0 mt-0 text-sm leading-relaxed text-gray-600">
                  Remove invalid, outdated or purchased addresses. Bounces mostly come from addresses that no longer
                  exist or were never opted in
                </Text>
              </Section>
            )}

            {metrics.includes('complaint') && (
              <Section className="mb-3">
                <Text className="mb-1 mt-0 text-sm font-medium text-gray-900">Only email people who opted in</Text>
                <Text className="mb-0 mt-0 text-sm leading-relaxed text-gray-600">
                  Complaints happen when recipients mark your email as spam. Make sure every contact asked to hear from
                  you and can easily unsubscribe
                </Text>
              </Section>
            )}

            <Section className="mb-3">
              <Text className="mb-1 mt-0 text-sm font-medium text-gray-900">Contact support</Text>
              <Text className="mb-0 mt-0 text-sm leading-relaxed text-gray-600">
                Once you have addressed the cause, reach out to support with what you changed and we will review
                re-enabling your project
              </Text>
            </Section>
          </Section>

          <Section className="mb-6">
            <Link
              href={`${dashboardUrl}/settings?tab=security`}
              className="inline-block rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white no-underline"
            >
              View sending reputation
            </Link>
          </Section>
        </Section>

        <Footer projectId={projectId} landingUrl={landingUrl} />
      </EmailLayout>
    );
  }

  const policy = POLICY_COPY[reason];

  return (
    <EmailLayout>
      <Header />

      <Section className="px-8 pb-10 pt-10">
        <Heading className="mb-2 mt-0 text-2xl font-semibold tracking-tight text-gray-900">Project disabled</Heading>

        <Text className="mb-4 mt-0 text-base leading-relaxed text-gray-600">
          Your project <strong className="font-medium text-gray-900">{projectName}</strong> has been disabled. All
          scheduled campaigns and workflows have been cancelled.
        </Text>

        <Text className="mb-8 mt-0 text-base leading-relaxed text-gray-600">
          Our automated screening flagged email sent from this project as {policy.flagged}, which our{' '}
          <Link href={`${landingUrl}/terms#acceptable-use`} className="text-gray-900 underline">
            Terms of Service
          </Link>{' '}
          do not allow (section {policy.section}). The project was disabled automatically, without a manual check, to
          protect recipients.
        </Text>

        <Heading className="mb-4 mt-0 text-lg font-semibold text-gray-900">Next steps</Heading>

        <Section className="mb-8">
          <Section className="mb-3">
            <Text className="mb-1 mt-0 text-sm font-medium text-gray-900">Ask for a review</Text>
            <Text className="mb-0 mt-0 text-sm leading-relaxed text-gray-600">
              If you think this is a mistake, reply to this email. A person will review the decision and get back to
              you. You can also take the matter to court.
            </Text>
          </Section>

          <Section className="mb-3">
            <Text className="mb-1 mt-0 text-sm font-medium text-gray-900">Check what you sent</Text>
            <Text className="mb-0 mt-0 text-sm leading-relaxed text-gray-600">{policy.check}</Text>
          </Section>
        </Section>

        <Section className="mb-6">
          <Link
            href={dashboardUrl}
            className="inline-block rounded-md bg-gray-900 px-6 py-3 text-sm font-medium text-white no-underline"
          >
            View project dashboard
          </Link>
        </Section>
      </Section>

      <Footer projectId={projectId} landingUrl={landingUrl} />
    </EmailLayout>
  );
}

export default ProjectDisabledEmail;
