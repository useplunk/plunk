import {Button} from '@plunk/ui';
import {ArrowRight} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';

import {FirstEmail, SendFromCode} from '../../components/onboarding/FirstEmail';
import {OnboardingLayout} from '../../components/onboarding/OnboardingLayout';

/**
 * The first send on its own, where the "domain verified" email leads. Outside the setup's gate, so
 * it also works for someone who skipped the setup or picked no path on this device.
 */
export default function OnboardingSend() {
  return (
    <>
      <NextSeo title="Send your first email" />
      <OnboardingLayout
        title="Send your first email."
        intro="It’s written already. Send it to yourself and see it arrive."
      >
        <section className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
          <FirstEmail />
        </section>
        <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-neutral-900">Or send it from your app</h2>
            <p className="text-sm text-neutral-600">
              Put a secret key in the code first.{' '}
              <Link
                href="/settings?tab=general#api-keys"
                className="font-medium text-neutral-900 underline decoration-neutral-400 underline-offset-2 hover:decoration-neutral-900"
              >
                Create a key
              </Link>
            </p>
          </div>
          <SendFromCode />
        </section>
        <div className="flex justify-end">
          <Button asChild>
            <Link href="/">
              Continue to dashboard
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </OnboardingLayout>
    </>
  );
}
