import {
  AgentSetup,
  CustomerIoMark,
  CustomerLogos,
  DifferenceSnippets,
  FAQSection,
  FeatureCTA,
  Footer,
  HeroSnippets,
  HomeBento,
  Navbar,
  MailchimpMark,
  PriceComparison,
  QuoteWall,
  ResendMark,
  SectionHeader,
  SendGridMark,
  UseSendMark,
} from '../components';
import type {FAQ, PriceRow, Quote} from '../components';
import {motion} from 'framer-motion';
import {DASHBOARD_URI, WIKI_URI} from '../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';
import Image from 'next/image';
import plunkLogo from '../../public/assets/logo.svg';
import Artur from '../../public/assets/artur.png';
import Joe from '../../public/assets/joe.png';
import Noah from '../../public/assets/noah.png';
import Pierre from '../../public/assets/pierre.png';
import Jonni from '../../public/assets/jonni.png';
import Alisson from '../../public/assets/alisson.png';
import Malte from '../../public/assets/malte.jpg';
import Link from 'next/link';
import {ArrowRight, ArrowUpRight} from 'lucide-react';

/** Plunk's own mark, to sit beside the competitor glyphs in the price chart. */
const PlunkMark = () => (
  <Image src={plunkLogo} alt="" aria-hidden width={20} height={20} className={'h-5 w-5 flex-shrink-0 dark:invert'} />
);

/**
 * The one label for the one action: every signup button on the page uses it,
 * so the same door never goes by different names (PRODUCT.md: one way to do a
 * thing).
 */
const SIGNUP_LABEL = 'Start for free';
const SIGNUP_HREF = `${DASHBOARD_URI}/auth/signup`;

// The most specific quote we have: why they left, what they wanted, and that
// it stuck. Given on the record on 2026-05-01.
const story: Quote = {
  testimonial:
    'We’ve tried all the big email sender services. All of them were expensive and complicated. We wanted a simple, fairly-priced solution, and then we found Plunk. We switched from day one and have never looked back!',
  highlight: 'We wanted a simple, fairly-priced solution, and then we found Plunk.',
  author: 'Malte Prüser',
  image: Malte,
  role: 'CEO at Krater.ai',
};

const quotes: Quote[] = [
  {
    testimonial: 'Transparent and intuitive UI, extremely easy setup & automation and great support.',
    author: 'Artur Czemiel',
    image: Artur,
    role: 'Founder at GraphQL Editor',
  },
  {
    testimonial: 'I’ve been using Plunk for building & sending out marketing emails and genuinely love it!',
    author: 'Joe Ashwell',
    image: Joe,
    role: 'Founder at UnwindHR',
  },
  {
    testimonial: 'I loved the ease of use, beautiful UI and great UX. Everything simply works.',
    author: 'Alisson Leal',
    image: Alisson,
    role: 'Founder at Brapi',
  },
  {
    testimonial: 'Simple to use, efficient and no regrets!',
    author: 'Noah Di Gesu',
    image: Noah,
    role: 'Founder at Smoothey',
  },
  {
    testimonial: 'Lots of care put into Plunk',
    author: 'Jonni Lundy',
    image: Jonni,
    role: 'Founding Operations Manager at Resend',
  },
  {
    testimonial: 'Clean design, easy to understand, fair pricing.',
    author: 'Pierre Jacquel',
    image: Pierre,
    role: 'Founder at Landingly',
  },
];

// The four most visited comparison pages, most visited first. Each line is a
// claim its /vs page makes, so check that page before changing one.
const competitors = [
  {name: 'Resend', slug: 'resend', mark: <ResendMark />, line: 'One plan for transactional and marketing email, with contacts free.'},
  {name: 'SendGrid', slug: 'sendgrid', mark: <SendGridMark />, line: 'Campaigns and automation on every account, billed per email.'},
  {name: 'Customer.io', slug: 'customerio', mark: <CustomerIoMark />, line: 'Event-driven workflows, sending within minutes of signing up.'},
  {name: 'useSend', slug: 'usesend', mark: <UseSendMark />, line: 'Both open source. Plunk adds workflows, segments and EU hosting.'},
];

/**
 * What 10,000 emails a month costs: each provider's cheapest plan that covers
 * that volume, at its published monthly price (US pricing pages, checked
 * 2026-12-21). Plunk: 10,000 × €0.001. Resend: Pro, 50,000 emails. SendGrid:
 * Essentials 50k. Mailchimp: Essentials at 501–1,500 contacts, the smallest
 * tier whose send limit (10× contacts) reaches 10,000; the 500-contact tier
 * stops at 5,000. Resend leads because it is where most switchers come from.
 */
const prices: PriceRow[] = [
  {name: 'Plunk', monthly: 10, currency: 'EUR', logo: <PlunkMark />},
  {name: 'Resend', monthly: 20, currency: 'USD', logo: <ResendMark />},
  {name: 'SendGrid', monthly: 19.95, currency: 'USD', logo: <SendGridMark />},
  {name: 'Mailchimp', monthly: 26.5, currency: 'USD', logo: <MailchimpMark />},
];

/**
 * Rendered on the page as well as emitted as `FAQPage` structured data by
 * `FAQSection`: Google's structured-data policy requires the content to be
 * present for the reader.
 */
const faqs: FAQ[] = [
  {
    question: 'How is Plunk different from other email tools?',
    answer:
      'Most email tools do one of transactional email, campaigns or automation, so teams run two side by side. Plunk does all three on one contact list, and the code is open source.',
  },
  {
    question: 'Do I have to host Plunk myself?',
    answer:
      'No. We run it for you in the EU, and that is where most teams start. The code is public, so you can also run it on your own servers.',
  },
  {
    question: 'Can I use Plunk for transactional email?',
    answer:
      'Yes. Signup confirmations, password resets, receipts and any other one-off message go out through the same API and the same verified domains as your campaigns.',
  },
  {
    question: 'Can I send newsletters and broadcasts?',
    answer:
      'Yes. Build a campaign against your whole list or any segment, schedule it, and track opens, clicks and bounces per send.',
  },
  {
    question: 'Which languages and frameworks does Plunk support?',
    answer:
      'Any language that can make an HTTP request can use the REST API. Frameworks with built-in mail, like Laravel, Rails or Django, can send through Plunk by pointing their SMTP settings at it.',
  },
  {
    question: 'What does Plunk cost?',
    answer:
      'There are two plans. The free one covers 1,000 emails a month and carries Plunk branding. The paid one is €0.001 per email with no branding and no feature tiers. Contacts are unlimited on both, so storing a million you never mail costs nothing.',
  },
];

export default function Index() {
  return (
    <>
      <NextSeo
        canonical="https://www.useplunk.com"
        title="Plunk: The Open-Source Email Platform"
        description="Transactional email, campaigns and workflows on one contact list. Open source and hosted in the EU, at €0.001 per email with unlimited contacts."
        openGraph={{
          url: 'https://www.useplunk.com',
          title: 'Plunk: The Open-Source Email Platform',
          description:
            'Transactional email, campaigns and workflows on one contact list. Open source and hosted in the EU, at €0.001 per email with unlimited contacts.',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=The+Open-Source+Email+Platform',
              width: 1200,
              height: 630,
              alt: 'Plunk: The Open-Source Email Platform',
            },
          ],
        }}
      />
      {/* Plain `<script>` tags, not `next/script`. See the note in
          `FAQSection`: the default `afterInteractive` strategy injects these
          after hydration, leaving the structured data out of the
          server-rendered HTML. */}
      <script
        id={`corp-schema-index`}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Organization',
            'name': 'Plunk',
            'alternateName': 'UsePlunk',
            'url': 'https://www.useplunk.com',
            'logo': 'https://www.useplunk.com/assets/logo.png',
            'sameAs': ['https://x.com/useplunk', 'https://github.com/useplunk/plunk'],
          }),
        }}
      />
      <script
        id={`website-schema-index`}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            'name': 'Plunk',
            'url': 'https://www.useplunk.com',
          }),
        }}
      />
      <script
        id={`software-schema-index`}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            'name': 'Plunk',
            'url': 'https://www.useplunk.com',
            'description':
              'Open-source email platform for transactional email, marketing campaigns, and workflow automation, on one contact list.',
            'image': 'https://www.useplunk.com/api/og?title=The+Open-Source+Email+Platform',
            'applicationCategory': 'BusinessApplication',
            'applicationSubCategory': 'Email Marketing Software',
            'operatingSystem': 'Web, Docker',
            'offers': {
              '@type': 'Offer',
              'price': '0',
              'priceCurrency': 'EUR',
              'priceSpecification': {
                '@type': 'UnitPriceSpecification',
                'price': '0.001',
                'priceCurrency': 'EUR',
                'unitText': 'email',
              },
            },
            'featureList':
              'Workflow Automation, Dynamic Segmentation, Campaign Management, Analytics, Developer API, Custom Domains, Self-Hosting, Open Source',
          }),
        }}
      />

      <Navbar />

      <div>
        <main className={'text-neutral-800'}>
          <section className={'relative overflow-hidden'}>
            <div className={'mx-auto max-w-[88rem] px-6 pb-20 pt-20 sm:px-10 sm:pt-28 lg:pb-28'}>
              <div className={'hero-enter mx-auto max-w-5xl text-center'}>
                <h1
                  className={
                    'font-display text-display font-extrabold leading-none tracking-[-0.04em] text-neutral-900'
                  }
                >
                  The open-source
                  <br />
                  email platform
                </h1>
                {/* The h1 already says "platform"; the one thing left to say is
                    that all three kinds of email run against a single contact
                    list. */}
                <p className={'mx-auto mt-8 max-w-2xl text-balance text-lg leading-relaxed text-neutral-600 sm:text-xl'}>
                  Transactional email, campaigns and workflows. One contact list, €1 per 1,000 emails.
                </p>

                <div className={'mt-10 flex flex-wrap justify-center gap-3'}>
                  <motion.a
                    whileHover={{scale: 1.015}}
                    whileTap={{scale: 0.985}}
                    href={SIGNUP_HREF}
                    className={
                      'group inline-flex items-center gap-2 rounded-full bg-neutral-900 px-8 py-4 text-base font-semibold text-white transition hover:bg-neutral-800'
                    }
                  >
                    {SIGNUP_LABEL}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </motion.a>
                  <Link
                    href={WIKI_URI}
                    target={'_blank'}
                    rel={'noopener noreferrer'}
                    className={
                      'inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-white px-8 py-4 text-base font-semibold text-neutral-900 transition hover:border-neutral-900'
                    }
                  >
                    Read the docs
                  </Link>
                </div>
                <p className={'mt-5 text-ui text-neutral-500'}>No credit card needed to start</p>
              </div>

              <div className={'mt-16 sm:mt-20'} data-nosnippet>
                <HeroSnippets />
              </div>
            </div>
          </section>

          <section aria-label="Customers">
            <div className={'mx-auto max-w-[88rem] px-6 pb-16 pt-4 sm:px-10 sm:pb-20'}>
              <motion.div
                initial={{opacity: 0, y: 8}}
                whileInView={{opacity: 1, y: 0}}
                viewport={{once: true}}
                transition={{duration: 0.6, ease: [0.22, 1, 0.36, 1]}}
                className={'flex flex-col items-center gap-6'}
              >
                <p className={'text-ui text-neutral-500'}>Built into products at</p>
                <CustomerLogos />
              </motion.div>
            </div>
          </section>

          {/* Straight after the logos, so it frames everything below it. */}
          <section className={'mx-auto max-w-[88rem] px-6 py-24 sm:px-10 sm:py-32'}>
            <SectionHeader title={'2,500+ products send with Plunk.'} />
            <div className={'mt-14'}>
              <DifferenceSnippets />
            </div>
            <a
              href={'https://github.com/useplunk/plunk'}
              target={'_blank'}
              rel={'noopener noreferrer'}
              className={
                'group mt-10 inline-flex items-center gap-2 text-ui font-semibold text-neutral-900 underline-offset-4 hover:underline'
              }
            >
              Read the source on GitHub
              <ArrowUpRight
                className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                strokeWidth={2}
              />
            </a>
          </section>

          <section className={'mx-auto max-w-[88rem] px-6 py-24 sm:px-10 sm:py-32'}>
            <SectionHeader
              title={'More than an email API.'}
              subtitle={'All of it is included, from your first email.'}
            />

            <div className={'mt-14'}>
              <HomeBento />
            </div>

            <p className={'mt-10 max-w-[65ch] text-neutral-600'}>
              Also included: a visual and HTML{' '}
              <Link href={'/features/email-editor'} className={'font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4 transition hover:decoration-neutral-900'}>
                email editor
              </Link>
              , and{' '}
              <Link href={'/features/smtp'} className={'font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4 transition hover:decoration-neutral-900'}>
                SMTP
              </Link>{' '}
              for tools that only take a mail server, like WordPress or Supabase Auth.
            </p>
          </section>

          <section>
            <div className={'mx-auto max-w-[88rem] px-6 py-24 sm:px-10 sm:py-32'}>
              {/* Copy beside the picture rather than above it: the picture
                  is the argument here, so it gets the wider column. */}
              <div className={'grid items-center gap-12 lg:grid-cols-12 lg:gap-16'}>
                <div className={'lg:col-span-5'}>
                  <SectionHeader
                    title={'Skip the dashboard.'}
                    subtitle={
                      'Connect Claude, Cursor or any MCP client. Your agent creates the project, adds your domain, writes the templates and builds the workflows.'
                    }
                  />
                  <p className={'mt-5 max-w-[46ch] text-neutral-600'}>
                    Sign in once and you can reach your first email without opening the dashboard. Anything that sends
                    to several people waits for your approval.
                  </p>

                  <Link
                    href={'/features/mcp'}
                    className={
                      'group mt-8 inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-white px-6 py-3 text-ui font-semibold text-neutral-900 transition hover:border-neutral-900'
                    }
                  >
                    Explore the MCP server
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>

                <div className={'min-w-0 lg:col-span-7'}>
                  <AgentSetup />
                </div>
              </div>
            </div>
          </section>

          {/* Names run at `text-4xl`, not larger, so competitor brands are not
              the most prominent words on the page after the h1. */}
          <section className={'mx-auto max-w-[88rem] px-6 py-20 sm:px-10 sm:py-28'}>
            <SectionHeader
              title={'Replace your email stack'}
              subtitle={'Most teams pay for two of these at once.'}
            />

            <ul className={'mt-12 divide-y divide-neutral-200 border-y border-neutral-200'}>
              {competitors.map((c, i) => (
                <motion.li
                  key={c.slug}
                  initial={{opacity: 0, y: 10}}
                  whileInView={{opacity: 1, y: 0}}
                  viewport={{once: true, margin: '-8%'}}
                  transition={{duration: 0.45, delay: i * 0.05, ease: [0.22, 1, 0.36, 1]}}
                >
                  <Link
                    href={`/vs/${c.slug}`}
                    className={
                      'group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 py-6 transition-colors hover:bg-neutral-50 focus-visible:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 lg:grid-cols-12 lg:gap-x-10'
                    }
                  >
                    <span
                      className={
                        'flex items-center gap-4 font-display text-3xl font-semibold tracking-[-0.025em] text-neutral-900 transition-transform duration-300 group-hover:translate-x-1 sm:gap-5 sm:text-4xl lg:col-span-4'
                      }
                    >
                      {/* The name already says who it is, so the mark is hidden from screen readers. */}
                      <span
                        aria-hidden
                        className={
                          'text-neutral-400 transition-colors group-hover:text-neutral-900 [&>svg]:h-7 [&>svg]:w-7 sm:[&>svg]:h-8 sm:[&>svg]:w-8'
                        }
                      >
                        {c.mark}
                      </span>
                      {c.name}
                    </span>
                    <span
                      className={
                        'col-span-2 row-start-2 text-lead text-neutral-600 lg:col-span-6 lg:row-start-auto'
                      }
                    >
                      {c.line}
                    </span>
                    <span
                      className={
                        'col-start-2 row-start-1 flex items-center justify-end gap-3 text-ui font-semibold text-neutral-500 transition group-hover:text-neutral-900 lg:col-span-2 lg:col-start-auto lg:row-start-auto'
                      }
                    >
                      <span className={'hidden sm:inline'}>Compare</span>
                      <ArrowRight
                        className={'h-5 w-5 transition-transform group-hover:translate-x-0.5'}
                        strokeWidth={1.75}
                        aria-hidden
                      />
                    </span>
                  </Link>
                </motion.li>
              ))}
            </ul>

            {/* The list shows four of the comparison pages; this links the rest. */}
            <div className={'mt-8'}>
              <Link
                href={'/vs'}
                className={
                  'group inline-flex items-center gap-2 text-ui font-semibold text-neutral-900 underline-offset-4 hover:underline'
                }
              >
                All comparisons
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2} />
              </Link>
            </div>
          </section>

          {/* One grey tile, nothing nested inside it. Two rows on one grid:
              the claim, then the price beside the chart that proves it. */}
          <section className={'mx-auto max-w-[88rem] px-6 py-16 sm:px-10 sm:py-24'}>
            <motion.div
              initial={{opacity: 0, y: 16}}
              whileInView={{opacity: 1, y: 0}}
              viewport={{once: true, margin: '-10%'}}
              transition={{duration: 0.6, ease: [0.22, 1, 0.36, 1]}}
              className={'rounded-card px-6 py-14 sm:px-12 sm:py-16 lg:px-16 lg:py-20 bg-tile'}
            >
              <div className={'grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-16'}>
                <h2
                  className={'font-display text-h2 font-extrabold leading-[1.05] tracking-[-0.03em] text-neutral-900 lg:col-span-6'}
                >
                  No tiers to outgrow.
                </h2>
                {/* The contact-limit fact is the one competitors do not match,
                    so it is the one this line keeps. */}
                <p className={'max-w-[44ch] text-lead text-neutral-600 lg:col-span-6'}>
                  So you’ll never get the upgrade email. Contacts are free, however many you store.
                </p>
              </div>

              {/* `items-end`: the buttons and the chart's last row share a bottom edge. */}
              <div className={'mt-12 grid gap-14 border-t pt-12 lg:mt-16 lg:grid-cols-12 lg:items-end lg:gap-16 lg:pt-16 border-neutral-300'}>
                <div className={'lg:col-span-6'}>
                  <div className={'flex items-baseline gap-3 text-neutral-900'}>
                    <span className={'font-display text-7xl font-extrabold tracking-[-0.035em] sm:text-8xl'}>€0.001</span>
                    <span className={'text-xl text-neutral-600 sm:text-2xl'}>/email</span>
                  </div>

                  <div className={'mt-10 flex flex-wrap gap-3'}>
                    <motion.a
                      whileHover={{scale: 1.015}}
                      whileTap={{scale: 0.985}}
                      href={SIGNUP_HREF}
                      className={'inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-ui font-semibold transition bg-neutral-900 text-white hover:bg-neutral-800'}
                    >
                      {SIGNUP_LABEL}
                      <ArrowRight className="h-4 w-4" />
                    </motion.a>
                    <Link
                      href={'/pricing'}
                      className={
                        'rounded-full border border-neutral-300 bg-white px-7 py-3.5 text-ui font-semibold text-neutral-900 transition hover:border-neutral-900'
                      }
                    >
                      Pricing details
                    </Link>
                  </div>
                </div>

                <div className={'lg:col-span-6'}>
                  <p className={'mb-6 text-ui font-semibold text-neutral-900'}>A month of 10,000 emails</p>
                  <PriceComparison rows={prices} />
                </div>
              </div>
            </motion.div>
          </section>

          <section className={'mx-auto max-w-[88rem] px-6 py-24 sm:px-10 sm:py-32'}>
            {/* The pull quote opens the section, so the heading is for
                screen readers and outlines only. */}
            <h2 className={'sr-only'}>What customers say</h2>
            <QuoteWall story={story} quotes={quotes} />
          </section>

          <FAQSection faqs={faqs} schemaId={'faq-schema-index'} />

          <FeatureCTA
            title={'Start sending in 5 minutes.'}
            body={'Create an account, verify your domain and send. No credit card needed to start.'}
            secondary={{href: WIKI_URI, label: 'Read the docs', external: true}}
          />
        </main>
      </div>

      <Footer />
    </>
  );
}
