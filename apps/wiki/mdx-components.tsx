import type {InferPageType} from 'fumadocs-core/source';
import {Accordion, Accordions} from 'fumadocs-ui/components/accordion';
import {File, Files, Folder} from 'fumadocs-ui/components/files';
import {Step, Steps} from 'fumadocs-ui/components/steps';
import {Tab, Tabs} from 'fumadocs-ui/components/tabs';
import {TypeTable} from 'fumadocs-ui/components/type-table';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type {MDXComponents} from 'mdx/types';

import type {ComponentProps} from 'react';

import {OpenAPIPage} from '@/components/api-page';
import {openapi} from '@/lib/openapi';
import type {source} from '@/lib/source';

export function getMDXComponents(components?: MDXComponents, page?: InferPageType<typeof source>): MDXComponents {
  return {
    ...(defaultMdxComponents as MDXComponents),
    Accordion,
    Accordions,
    File,
    Files,
    Folder,
    Step,
    Steps,
    Tab,
    Tabs,
    TypeTable,
    // Generated API pages render `<OpenAPIPage document operations />`; the documents are loaded
    // on the server and handed over preloaded.
    OpenAPIPage: async (props: ComponentProps<typeof OpenAPIPage>) => (
      <OpenAPIPage {...props} {...(page ? await openapi.preloadOpenAPIPage(page) : {})} />
    ),
    ...(components || {}),
  } as MDXComponents;
}
