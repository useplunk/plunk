'use client';

import {TranslationProvider} from '@fuma-translate/react';
import {createOpenAPIPage} from 'fumadocs-openapi/ui';
import type {ComponentProps} from 'react';

const BaseOpenAPIPage = createOpenAPIPage({
  content: {
    // The default layout, with the method and path above the description: some descriptions fill a screen.
    renderOperationLayout: slots => (
      <div className="flex flex-col gap-x-6 gap-y-4 @4xl:flex-row @4xl:items-start">
        <div className="min-w-0 flex-1 prose-no-margin">
          {slots.header}
          {slots.apiPlayground}
          {slots.description}
          {slots.authSchemes}
          {slots.parameters}
          {slots.body}
          {slots.responses}
          {slots.callbacks}
        </div>
        <div className="@4xl:sticky @4xl:top-[calc(var(--fd-docs-row-3,0px)+1rem)] @4xl:flex @4xl:max-h-[calc(var(--fd-docs-height,100dvh)-var(--fd-docs-row-3,0px)-2rem)] @4xl:w-[400px] @4xl:flex-col">
          {slots.apiExample}
        </div>
      </div>
    ),
  },
});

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
