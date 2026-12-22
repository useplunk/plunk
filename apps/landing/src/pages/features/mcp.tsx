import {
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureProof,
  FeatureTiles,
  Footer,
  McpAccessPicture,
  McpConnectPicture,
  McpHeroPicture,
  McpStatusPicture,
  McpWaitPicture,
  McpWorkflowPicture,
  MoreFeatures,
  Navbar,
} from '../../components';
import type {FAQ, FeatureTile} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React from 'react';
import {NextSeo} from 'next-seo';

/*
 * The homepage's "Skip the dashboard" angle, with claims the server backs.
 * Sends that ask first: campaigns, emails to several recipients and workflows
 * that send (mcp-server.mdx); one email to one address does not, so the copy
 * never says "every send". Billing, team members, API keys and editing
 * templates or campaigns are dashboard-only (landing-playbook.md section 2).
 */

const MCP_URL = 'https://mcp.useplunk.com/mcp';

const tiles: FeatureTile[] = [
  {
    title: 'Sends wait for you.',
    copy: 'Campaigns, emails to several people and workflows that send ask you first, with the number of people they reach.',
    picture: <McpWaitPicture />,
  },
  {
    title: 'It can check delivery.',
    copy: 'Ask whether an email arrived and the agent reads its status: delivered, opened or bounced.',
    picture: <McpStatusPicture />,
  },
  {
    title: 'Read-only when you want it.',
    copy: 'Choose Read only when you sign in, and your agent can look at everything but change nothing.',
    picture: <McpAccessPicture />,
  },
  {
    title: 'Broken workflows stay off.',
    copy: 'Steps are checked before they’re saved, and a workflow that would fail can’t be switched on.',
    picture: <McpWorkflowPicture />,
    span: 'half',
  },
  {
    title: 'One address, nothing to install.',
    copy: 'Add the address to your client, sign in in your browser and pick the projects it may use.',
    picture: <McpConnectPicture />,
    span: 'half',
  },
];

const faqs: FAQ[] = [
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
      'The MCP server is free on every plan. Emails your agent sends cost the same as any other, €0.001 each.',
  },
];

const description =
  'Connect Claude, Cursor or any MCP client to Plunk. Your agent sets up the project, domain, templates and workflows, and bulk sends wait for your approval.';

export default function MCPFeature() {
  return (
    <>
      <NextSeo
        title="MCP Server for Claude, Cursor and AI Agents | Plunk"
        description={description}
        canonical="https://www.useplunk.com/features/mcp"
        openGraph={{
          title: 'MCP Server for Claude, Cursor and AI Agents | Plunk',
          description,
          url: 'https://www.useplunk.com/features/mcp',
          images: [
            {
              url: 'https://www.useplunk.com/api/og?title=MCP+Server&tag=Feature',
              alt: 'Plunk MCP Server',
              width: 1200,
              height: 630,
            },
          ],
        }}
      />

      <Navbar />

      <main className={'text-neutral-800'}>
        <FeatureHero
          title={'Set up email from Claude or Cursor.'}
          subtitle={
            'Connect any MCP client and your agent creates the project, adds your domain, writes the templates and builds the workflows. Anything that sends to several people waits for your approval.'
          }
          docsHref={`${WIKI_URI}/mcp-server`}
          docsLabel={'MCP docs'}
          artifact={<McpHeroPicture />}
        />

        <FeatureTiles label={'What your agent can do'} tiles={tiles} />

        <FeatureProof
          title={'Everything it builds is yours to edit.'}
          body={
            'The projects, templates and workflows your agent makes are ordinary Plunk objects in your dashboard. Plunk is open source, and 2,500+ products send with it.'
          }
        />

        <FAQSection faqs={faqs} schemaId={'faq-mcp'} />

        <FeatureCTA
          title={'Connect your agent.'}
          body={'Create a free account, add the address to your client and ask for your first project.'}
        />

        <MoreFeatures current={'/features/mcp'} />
      </main>

      <Footer />
    </>
  );
}
