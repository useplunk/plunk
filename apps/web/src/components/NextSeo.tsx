import {generateNextSeo, type NextSeoProps} from 'next-seo/pages';
import Head from 'next/head';

/** A page's title and robots tags. The title goes through the template set in `_app`. */
export function NextSeo(props: NextSeoProps) {
  return <Head>{generateNextSeo(props)}</Head>;
}
