/**
 * Tools for a signed-in user's account: which projects they have, creating one, and what is left to
 * set up. A project key belongs to one project, so none of these exist for it.
 */

import * as z from 'zod';

import type {PlunkClient} from '../client.js';

import {jsonResult, register, registerAccountTool, runTool, type ToolContext} from './shared.js';

interface Project {
  id: string;
  name: string;
  role?: string;
  disabled: boolean;
}

export function registerProjectTools(ctx: ToolContext, client: PlunkClient): void {
  const {account} = ctx.projects;

  if (!account) {
    return;
  }

  registerAccountTool(
    ctx,
    'plunk_list_projects',
    {
      title: 'List projects',
      description: [
        '**Purpose:** List the Plunk projects the user gave you access to. Their `id` is the `project` argument',
        'of every other tool.',
        '',
        '**Returns:** Each project with `id`, `name`, the user’s `role` and whether it is `disabled`.',
        '',
        '**When to use:** First, before any other tool, unless you already have the project ID.',
      ].join('\n'),
      annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false},
    },
    async () =>
      runTool(async () => {
        const projects = (await client.request<Project[]>({path: '/users/@me/projects'})).map(
          ({id, name, role, disabled}) => ({id, name, role, disabled}),
        );

        const summary =
          projects.length > 0
            ? `${projects.length} project${projects.length === 1 ? '' : 's'}.`
            : account.canCreateProjects
              ? 'No projects yet. Create one with plunk_create_project.'
              : 'No projects. The user can create one in the Plunk dashboard.';

        return jsonResult(summary, {projects});
      }),
  );

  if (account.canCreateProjects) {
    registerAccountTool(
      ctx,
      'plunk_create_project',
      {
        title: 'Create a project',
        description: [
          '**Purpose:** Create a Plunk project: a separate workspace with its own contacts, domains, emails and billing.',
          '',
          '**NOT for:** Another audience or campaign in an existing project. Check `plunk_list_projects` first, and',
          'only create one when the user asked for a new project or has none.',
          '',
          '**Returns:** The project. Use its `id` as the `project` argument from then on.',
        ].join('\n'),
        inputSchema: z.object({
          name: z.string().describe('The project name, usually the product or company.'),
        }),
        annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false},
      },
      async ({name}) =>
        runTool(async () => {
          const project = await client.request<Project>({method: 'POST', path: '/users/@me/projects', body: {name}});
          return jsonResult(`Created project "${project.name}".`, {id: project.id, name: project.name});
        }),
    );
  }

  register(
    ctx,
    'plunk_get_setup_status',
    {
      title: 'Get setup status',
      description: [
        '**Purpose:** See what a project still needs before it can send: a verified domain, contacts, an enabled',
        'workflow, a sent campaign.',
        '',
        '**When to use:** The user asks what is left to do, or you are setting up a project for them.',
      ].join('\n'),
      annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false},
    },
    async () =>
      runTool(async () => {
        const id = ctx.projects.current().projectId ?? '';
        const {data} = await client.request<{data: {hasVerifiedDomain: boolean}}>({
          path: `/projects/${encodeURIComponent(id)}/setup-state`,
        });

        return jsonResult(
          data.hasVerifiedDomain
            ? 'The project has a verified domain, so it can send.'
            : 'The project cannot send yet: it has no verified domain. Use plunk_list_domains to see whether one is pending.',
          data,
        );
      }),
  );
}
