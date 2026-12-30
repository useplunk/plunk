import React from 'react';

import type {FeaturePageContent} from '../../content/feature-pages';
import {WIKI_URI} from '../../lib/constants';
import {FAQSection} from '../FAQSection';
import {Page} from '../Page';

import {FeatureCTA} from './FeatureCTA';
import {FeatureHero} from './FeatureHero';
import {FeatureProof} from './FeatureProof';
import {FeatureTiles} from './FeatureTiles';
import {MoreFeatures} from './MoreFeatures';

/**
 * Every feature page, in one order: the hero, the tiles, why it is better on
 * Plunk, questions, the closing tile and the other features. The words come
 * from content/feature-pages, which the Markdown version is built from too;
 * the page adds the pictures.
 */
export function FeaturePage<C extends FeaturePageContent>({
  content: c,
  hero,
  pictures,
}: {
  content: C;
  hero: React.ReactNode;
  pictures: Record<C['tiles'][number]['key'], React.ReactNode>;
}) {
  return (
    <Page
      path={`/features/${c.slug}`}
      title={c.seo.title}
      description={c.seo.description}
      image={{...c.seo.image, tag: 'Feature'}}
    >
      <FeatureHero
        title={c.hero.title}
        subtitle={c.hero.subtitle}
        docsHref={`${WIKI_URI}${c.hero.docs.path}`}
        docsLabel={c.hero.docs.label}
        artifact={hero}
      />

      <FeatureTiles
        label={c.tilesLabel}
        tiles={c.tiles.map(tile => ({...tile, picture: pictures[tile.key as C['tiles'][number]['key']]}))}
      />

      <FeatureProof title={c.proof.title} body={c.proof.body} />

      <FAQSection faqs={[...c.faqs]} schemaId={`faq-${c.slug}`} />

      <FeatureCTA title={c.cta.title} body={c.cta.body} />

      <MoreFeatures current={c.slug} />
    </Page>
  );
}
