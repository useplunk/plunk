/**
 * Sender-domain tools.
 *
 * Read-only with a project key, on purpose. `POST /domains` and `DELETE /domains/:id` deliberately
 * skip the admin-role check when the caller authenticates with an API key
 * ("project-scoped by design"), so wrapping them would hand an agent authority
 * that a non-admin human member of the same project does not have. Listing and
 * verification status carry none of that, and they are the half that actually
 * prevents failed sends. A signed-in user is held to their own role by the API,
 * so they do get `plunk_add_domain`.
 */

import * as z from 'zod';

import type {PlunkClient} from '../client.js';

import {jsonResult, register, runTool, type ToolContext} from './shared.js';

interface Domain {
  id: string;
  domain: string;
  verified?: boolean;
}

export function registerDomainTools(ctx: ToolContext, client: PlunkClient): void {
  register(
    ctx,
    'plunk_list_domains',
    {
      title: 'List sender domains',
      description: [
        '**Purpose:** List the domains registered for the project and whether each one is verified.',
        'A `from` address is only accepted if its domain appears here **and** is verified.',
        '',
        '**NOT for:** Checking whether a recipient address is deliverable — that is `plunk_verify_email`.',
        'This is about the addresses you can send *from*, not the ones you send *to*.',
        '',
        '**Returns:** The project domains, each with `id`, `domain` and `verified`.',
        '',
        '**When to use:**',
        '- Before `plunk_send_email`, `plunk_create_campaign` or `plunk_create_template`, when you are',
        '  choosing or were given a `from` address — an unverified domain fails the send outright',
        '- The user asks what they can send from, or why a send was rejected',
        '',
        '**Key trigger phrases:** "what can I send from", "is my domain verified", "sender domain",',
        '"why was my email rejected"',
      ].join('\n'),
      annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true},
    },
    async () =>
      runTool(async () => {
        // The route carries a `:projectId` segment that the handler ignores —
        // it resolves the project from the API key instead. The segment still
        // has to be non-empty to match, so this passes a self-describing
        // placeholder rather than inventing an ID that looks real.
        const domains = await client.request<Domain[]>({path: '/domains/project/current'});

        const verified = domains.filter((entry) => entry.verified).map((entry) => entry.domain);

        const summary = verified.length
          ? `You can send from: ${verified.join(', ')}.`
          : 'No verified domains. Every send will be rejected until a domain is verified in the Plunk dashboard.';

        return jsonResult(summary, domains);
      }),
  );

  register(
    ctx,
    'plunk_check_domain',
    {
      title: 'Check domain verification',
      description: [
        '**Purpose:** Re-check the DNS verification status of one domain against the provider, and',
        'return what is still outstanding.',
        '',
        ...(ctx.projects.account
          ? ['**NOT for:** Adding a domain, which is `plunk_add_domain`. Removing one is done in the dashboard.']
          : [
              '**NOT for:** Adding or removing a domain — those are dashboard operations and are not exposed',
              'here. Point the user at Plunk → Settings → Domains for those.',
            ]),
        '',
        '**Returns:** The current verification status, and under `dns` where the DNS is managed and the state of each',
        'record: `found`, `missing`, `different` (another value, in `found`), `misplaced` (under the wrong name, in',
        '`found`), `proxied` (turn the Cloudflare proxy off) or `unknown`. The `dkim-*` records verify the domain; the',
        '`mail-from-*` ones are recommended. `isReady` means the user is done and only Amazon still has to confirm.',
        '',
        '**Note:** This performs a live DNS check rather than reading a cached flag, so call it when',
        'the user has just added DNS records and wants to know whether they have propagated — not in a',
        'polling loop. DNS changes commonly take minutes to hours.',
        '',
        '**Key trigger phrases:** "check my DNS", "did the records propagate", "verify my domain now"',
      ].join('\n'),
      inputSchema: z.object({
        id: z.string().describe('The domain ID, as returned by plunk_list_domains.'),
      }),
      annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true},
    },
    async ({id}) =>
      runTool(async () => {
        const path = `/domains/${encodeURIComponent(id)}`;
        const [status, dns] = await Promise.all([
          client.request<Record<string, unknown>>({path: `${path}/verify`}),
          // Self-hosted servers from before this route have only the status
          client.request({path: `${path}/dns`}).catch(() => undefined),
        ]);
        return jsonResult('Domain verification status:', {...status, dns});
      }),
  );

  if (!ctx.projects.account) {
    return;
  }

  register(
    ctx,
    'plunk_add_domain',
    {
      title: 'Add a sender domain',
      description: [
        '**Purpose:** Add a domain the project can send from, and get the DNS records that verify it.',
        '',
        '**Returns:** The domain and its `dnsRecords`. Show the user every record exactly as returned. `name` is',
        'relative to the domain. If you have access to their DNS provider, ask before adding them yourself.',
        '',
        '**After it:** Verification runs on its own once the records are live, from minutes to hours later. Check',
        'with `plunk_check_domain` when the user says they added them, not in a loop.',
        '',
        '**Fails when** the domain belongs to another project, or the user is not an admin of this one.',
        '',
        '**Key trigger phrases:** "link my domain", "set up example.com", "send from my domain"',
      ].join('\n'),
      inputSchema: z.object({
        domain: z.string().describe('The domain to send from, such as example.com. No https:// and no path.'),
      }),
      annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true},
    },
    async ({domain}) =>
      runTool(async () => {
        // The API checks it against the project of the request, which the client sends in a header
        const projectId = ctx.projects.current().projectId;
        const added = await client.request<Domain>({method: 'POST', path: '/domains', body: {projectId, domain}});
        return jsonResult(`Added ${added.domain}. It can send once these DNS records are live:`, added);
      }),
  );
}
