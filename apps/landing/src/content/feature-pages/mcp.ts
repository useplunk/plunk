import {MCP_URL} from '../../lib/constants';

import type {FeaturePageContent} from './types';

/*
 * The homepage's "Skip the dashboard" angle, with claims the server backs.
 * Sends that ask first: campaigns, emails to several recipients and workflows
 * that send (mcp-server.mdx); one email to one address does not, so the copy
 * never says "every send". Billing, team members, API keys and editing
 * templates or campaigns are dashboard-only (landing-playbook.md section 2).
 */
export const mcp = {
  slug: 'mcp',
  seo: {
    title: 'MCP Server for Claude, Cursor and AI Agents | Plunk',
    description:
      'Connect Claude, Cursor or any MCP client to Plunk. Your agent sets up the project, domain, templates and workflows, and bulk sends wait for your approval.',
    image: {title: 'MCP Server', alt: 'Plunk MCP Server'},
  },
  hero: {
    title: 'Set up email from Claude or Cursor.',
    subtitle:
      'Connect any MCP client and your agent creates the project, adds your domain, writes the templates and builds the workflows. Anything that sends to several people waits for your approval.',
    docs: {path: '/mcp-server', label: 'MCP docs'},
  },
  tilesLabel: 'What your agent can do',
  tiles: [
    {
      key: 'wait',
      title: 'Sends wait for you.',
      copy: 'Campaigns, emails to several people and workflows that send ask you first, with the number of people they reach.',
    },
    {
      key: 'status',
      title: 'It can check delivery.',
      copy: 'Ask whether an email arrived and the agent reads its status: delivered, opened or bounced.',
    },
    {
      key: 'access',
      title: 'Read-only when you want it.',
      copy: 'Choose Read only when you sign in, and your agent can look at everything but change nothing.',
    },
    {
      key: 'workflow',
      title: 'Broken workflows stay off.',
      copy: 'Steps are checked before they’re saved, and a workflow that would fail can’t be switched on.',
      span: 'half',
    },
    {
      key: 'connect',
      title: 'One address, nothing to install.',
      copy: 'Add the address to your client, sign in in your browser and pick the projects it may use.',
      span: 'half',
    },
  ],
  proof: {
    title: 'Everything it builds is yours to edit.',
    body: 'The projects, templates and workflows your agent makes are ordinary Plunk objects in your dashboard. Plunk is open source, and 2,500+ products send with it.',
  },
  faqs: [
    {
      question: 'Which clients does the Plunk MCP server work with?',
      answer: `Any app that connects to remote MCP servers, such as Claude and Claude Code, signs in at ${MCP_URL}. Any other client, Cursor included, runs the @plunk/mcp package with a secret key.`,
    },
    {
      question: 'What can’t the agent do?',
      answer:
        'Billing, team members and API keys stay in the dashboard, and so does editing a template or campaign that already exists. The agent can create them, send, and read results.',
    },
    {
      question: 'Can an agent send email without asking me?',
      answer:
        'Not to more than one person. Sending a campaign or an email to several recipients asks you through your MCP client first, with the number of people it reaches, and so does turning on a workflow that sends. A single email to one address goes out without a prompt.',
    },
    {
      question: 'Does it work with a self-hosted Plunk instance?',
      answer:
        'Yes. Set MCP_URI on your instance to sign in through your own address, or point the @plunk/mcp package at your API with PLUNK_API_URL.',
    },
    {
      question: 'What does it cost?',
      answer:
        'The MCP server is free for everyone. Emails your agent sends cost the same as any other, €0.001 each.',
    },
  ],
  cta: {
    title: 'Connect your agent.',
    body: 'Create a free account, add the address to your client and ask for your first project.',
  },
  markdown: {
    title: 'MCP Server',
    beforeTiles: `## Connect

Add \`${MCP_URL}\` to any client that supports remote MCP servers (in Claude: Settings → Connectors; in Claude Code: \`claude mcp add --transport http plunk ${MCP_URL}\`), sign in in your browser and pick the projects it may use. Other clients, Cursor included, run the \`@plunk/mcp\` package with a secret key.`,
  },
} as const satisfies FeaturePageContent;
