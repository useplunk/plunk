import React from 'react';

import {CustomerLogos} from '../home/CustomerLogos';
import {SectionHeader} from '../SectionHeader';

/**
 * Why this feature is better on Plunk than on its own: one heading, one
 * sentence, and the customer logos as the proof under it.
 */
export function FeatureProof({title, body}: {title: string; body: string}) {
  return (
    <section
      className={'mx-auto grid max-w-[88rem] items-center gap-12 px-6 py-16 sm:px-10 sm:py-24 lg:grid-cols-2 lg:gap-16'}
    >
      <SectionHeader title={title} subtitle={body} />
      <CustomerLogos />
    </section>
  );
}
