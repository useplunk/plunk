import {CodeBlock, FeatureCTA, Footer, MoreTools, Navbar, SectionHeader, ToolHero, ToolPanel} from '../../components';
import {motion} from 'framer-motion';
import React, {useState} from 'react';
import {NextSeo} from 'next-seo';
import type {EmailVerificationResult as VerificationResult} from '@plunk/types';
import {verifyEmail} from '../../lib/emailVerification';
import {EmailVerificationResult} from '../../components/tools/EmailVerificationResult';
import {Button, Input} from '@plunk/ui';

// What /v1/verify takes and returns (Actions.ts), trimmed to the fields a signup form acts on.
const apiExample = `curl https://next-api.useplunk.com/v1/verify \\
  -H "Authorization: Bearer $PLUNK_SECRET_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"email": "ana@gmial.com"}'

# {
#   "success": true,
#   "data": {
#     "valid": false,
#     "isTypo": true,
#     "suggestedEmail": "ana@gmail.com",
#     "hasMxRecords": false
#   }
# }`;

export default function VerifyEmailPage() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const check = async (address: string) => {
    setError('');
    setResult(null);
    setLoading(true);

    try {
      const verificationResult = await verifyEmail(address);
      setResult(verificationResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to verify email');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    void check(email);
  };

  const checkSuggestion = (address: string) => {
    setEmail(address);
    void check(address);
  };

  return (
    <>
      <NextSeo
        title="Email Validator | Free Email Address Verification Tool | Plunk"
        description="Free email validator tool. Check email addresses for validity, typos, disposable domains, and MX record configuration. Verify any email instantly."
        canonical="https://www.useplunk.com/tools/verify-email"
        openGraph={{
          title: 'Email Validator | Free Email Address Verification Tool | Plunk',
          description: 'Free email validator. Check email addresses for validity, typos, disposable domains, and MX records. Verify any email instantly.',
          url: 'https://www.useplunk.com/tools/verify-email',
          images: [{url: 'https://www.useplunk.com/api/og?title=Free+Email+Address+Validator&tag=Tool', alt: 'Plunk Email Validator Tool', width: 1200, height: 630}],
        }}
      />

      <Navbar />

      <div>
        <main className={'text-neutral-800'}>
          <ToolHero
            title={'Email address verification'}
            subtitle={
              'Check any address for typos, disposable domains and missing MX records before it costs you a bounce.'
            }
          >
            <ToolPanel>
              <form onSubmit={handleVerify} className={'flex flex-col gap-3 sm:flex-row'}>
                <label htmlFor="email" className={'sr-only'}>
                  Email address
                </label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="user@example.com"
                  required
                  disabled={loading}
                  className={'h-11 flex-1'}
                />
                <Button type="submit" disabled={loading || !email} className={'h-11 px-6'}>
                  {loading ? 'Verifying…' : 'Verify email'}
                </Button>
              </form>
              {error && <p className={'mt-3 text-ui text-err'}>{error}</p>}
            </ToolPanel>

            {result && (
              <motion.div
                initial={{opacity: 0, y: 12}}
                animate={{opacity: 1, y: 0}}
                transition={{duration: 0.4, ease: [0.22, 1, 0.36, 1]}}
                className={'mt-6'}
              >
                <EmailVerificationResult result={result} onCheckSuggestion={checkSuggestion} />
              </motion.div>
            )}
          </ToolHero>

          <section className={'mx-auto max-w-[88rem] px-6 py-16 sm:px-10 sm:py-24'}>
            <div className={'grid items-start gap-12 lg:grid-cols-12 lg:gap-16'}>
              <div className={'lg:col-span-5'}>
                <SectionHeader
                  title={'Run the same check from your app.'}
                  subtitle={
                    'The Plunk API has this check built in. Call it at signup, so a mistyped address never reaches your list. It works with any Plunk key, on every account.'
                  }
                />
              </div>
              <div className={'min-w-0 lg:col-span-7'}>
                <CodeBlock code={apiExample} language={'bash'} title={'POST /v1/verify'} />
              </div>
            </div>
          </section>

          <MoreTools current={'verify-email'} />

          <FeatureCTA
            title={'Check addresses, then send.'}
            body={'Plunk verifies addresses, unsubscribes bounced ones and sends at €0.001 per email.'}
          />
        </main>
      </div>

      <Footer />
    </>
  );
}
