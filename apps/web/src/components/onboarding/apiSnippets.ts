import {API_URI} from '../../lib/constants';

import type {CodeSnippet} from './CodeTabs';

/** A POST to the public API, ready to paste, in every language the onboarding shows. */
export function apiSnippets(path: string, key: string, body: object): CodeSnippet[] {
  const url = `${API_URI}${path}`;
  const json = (spaces: number, indent: string) => JSON.stringify(body, null, spaces).replace(/\n/g, `\n${indent}`);

  return [
    {
      id: 'curl',
      label: 'cURL',
      code: `curl -X POST ${url} \\
  -H "Authorization: Bearer ${key}" \\
  -H "Content-Type: application/json" \\
  -d '${json(2, '    ')}'`,
    },
    {
      id: 'node',
      label: 'Node.js',
      code: `await fetch("${url}", {
  method: "POST",
  headers: {
    Authorization: "Bearer ${key}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${json(2, '  ')}),
});`,
    },
    {
      id: 'python',
      label: 'Python',
      code: `import requests

requests.post(
    "${url}",
    headers={"Authorization": "Bearer ${key}"},
    json=${json(4, '    ')},
)`,
    },
    {
      id: 'php',
      label: 'PHP',
      code: `$ch = curl_init("${url}");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer ${key}",
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => '${json(4, '    ')}',
]);
curl_exec($ch);`,
    },
  ];
}
