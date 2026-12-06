import fs from 'fs';

import {generateFiles} from 'fumadocs-openapi';
import {createOpenAPI} from 'fumadocs-openapi/server';

// Plain Node on purpose: tsx cannot load fumadocs-openapi's bundled CommonJS chunks.
// Keep the input in step with lib/openapi.ts.
const openapi = createOpenAPI({input: ['./openapi.local.json']});

if (!fs.existsSync('./openapi.local.json')) {
  console.error('openapi.local.json not found. Run generate-openapi.js first.');
  process.exit(1);
}

try {
  await generateFiles({
    input: openapi,
    output: './content/docs/api-reference',
    groupBy: 'tag',
    per: 'operation',
    includeDescription: true,
  });

  const generated = fs
    .readdirSync('./content/docs/api-reference', {recursive: true})
    .filter(f => f.toString().endsWith('.mdx') && f.toString().includes('/'));

  if (generated.length === 0) {
    console.error('No endpoint pages were generated. Check the OpenAPI spec.');
    process.exit(1);
  }
  console.log(`Generated ${generated.length} API reference pages.`);
} catch (error) {
  console.error('Failed to generate API reference pages:', error.message);
  process.exit(1);
}
