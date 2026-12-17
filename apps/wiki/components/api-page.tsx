'use client';

import {TranslationProvider} from '@fuma-translate/react';
import {createOpenAPIPage} from 'fumadocs-openapi/ui';
import type {ComponentProps} from 'react';

const BaseOpenAPIPage = createOpenAPIPage();

// fumadocs-openapi labels its sections in Title Case; the rest of the docs use sentence case.
// Keys are `<source text>(<note>)`, as listed in fumadocs-openapi/dist/.translations/keys.json.js.
const translations = {
  'Header Parameters(operation page)': 'Header parameters',
  'Path Parameters(operation page)': 'Path parameters',
  'Query Parameters(operation page)': 'Query parameters',
  'Cookie Parameters(operation page)': 'Cookie parameters',
  'Request Body(operation page)': 'Request body',
  'Response Body(operation page)': 'Response body',
  'Example Response(operation page)': 'Example response',
  'Example Request(operation page)': 'Example request',
  'Example Requests(operation page)': 'Example requests',
};

export function OpenAPIPage(props: ComponentProps<typeof BaseOpenAPIPage>) {
  return (
    <TranslationProvider translations={translations}>
      <BaseOpenAPIPage {...props} />
    </TranslationProvider>
  );
}
