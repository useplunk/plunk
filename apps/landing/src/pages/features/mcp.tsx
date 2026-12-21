import {
  AgentSnippet,
  CodeBlock,
  FAQSection,
  FeatureCTA,
  FeatureHero,
  FeatureHighlights,
  FeatureSection,
  Footer,
  McpCheckFragment,
  McpConfirmFragment,
  McpTestFragment,
  MoreFeatures,
  Navbar,
  ToolGroups,
} from '../../components';
import type {AgentExchangeCopy, ChecklistItem, Claim, FAQ, ToolGroup} from '../../components';
import {WIKI_URI} from '../../lib/constants';
import React, {useState} from 'react';
import {NextSeo} from 'next-seo';

/** Plunk Cloud's hosted server. A self-hosted instance serves its own at MCP_URI, which the docs cover. */
const MCP_URL = 'https://mcp.useplunk.com/mcp';

/**
 * Every tool the server registers when you sign in, grouped the way the dashboard is. Names drop
 * the plunk_ prefix; the intro says so once rather than every chip repeating it. Read and write are kept apart because read-only mode
 * registers the read tools and nothing else. A secret key belongs to one project, so the Projects
 * group and add_domain exist only for a signed-in account; their descriptions say so.
 */
const toolGroups: ToolGroup[] = [
  {
    title: 'Email',
    description:
      'Send one-off messages from any verified domain, now, later, or at most once a day, and fire the events that start workflows. The contact is created if it does not exist.',
    read: ['get_email', 'verify_email'],
    write: ['send_email', 'reschedule_email', 'cancel_email', 'track_event'],
  },
  {
    title: 'Contacts and segments',
    description:
      'Look up, create, update and delete contacts. Subscribe and unsubscribe take an email address, so there is no ID lookup first.',
    read: ['list_contacts', 'get_contact', 'list_segments'],
    write: [
      'create_contact',
      'update_contact',
      'subscribe_contact',
      'unsubscribe_contact',
      'delete_contact',
      'create_segment',
    ],
  },
  {
    title: 'Campaigns and templates',
    description:
      'Write a campaign, send yourself a test copy, release it to a segment and read the stats. Cancelling stops whatever has not gone out.',
    read: ['list_templates', 'list_campaigns', 'get_campaign', 'get_campaign_stats'],
    write: ['create_template', 'create_campaign', 'test_campaign', 'send_campaign', 'cancel_campaign'],
  },
  {
    title: 'Workflows',
    description:
      'Describe a flow and the agent builds it: trigger, emails, delays, yes/no and multi-branch conditions. It checks for errors before you can switch it on, then shows where each contact is.',
    read: [
      'list_workflows',
      'get_workflow',
      'check_workflow',
      'list_workflow_fields',
      'list_workflow_executions',
      'get_workflow_execution',
    ],
    write: [
      'create_workflow',
      'update_workflow',
      'duplicate_workflow',
      'delete_workflow',
      'add_workflow_step',
      'add_workflow_steps',
      'update_workflow_step',
      'delete_workflow_step',
      'connect_workflow_steps',
      'disconnect_workflow_steps',
      'set_workflow_enabled',
      'start_workflow_execution',
      'cancel_workflow_executions',
    ],
  },
  {
    title: 'Domains',
    description:
      'Add a sending domain when you sign in and get its DNS records, then check them once they are live. Removing a domain stays in the dashboard.',
    read: ['list_domains', 'check_domain'],
    write: ['add_domain'],
  },
  {
    title: 'Projects',
    description:
      'When you sign in, the agent can work across your projects, start a new one and see what each still needs before it can send.',
    read: ['list_projects', 'get_setup_status'],
    write: ['create_project'],
  },
];

const TOOL_COUNT = toolGroups.flatMap(group => [...group.read, ...group.write]).length;

/**
 * The hero: a workflow built by an agent, then held until you enable it. The
 * homepage shows a campaign send; this shows the other half of the server, and
 * the same approval gate.
 */
const exchange: AgentExchangeCopy = {
  prompt: 'Welcome new signups, then send tips three days later.',
  result: 'Built “Onboarding”: email, wait 3 days, email. No errors.',
  question: 'Enable “Onboarding”? It emails everyone who signs up.',
  accept: 'Enable',
  reject: 'Keep disabled',
};

const faqs: FAQ[] = [
  {
    question: 'Which clients does the Plunk MCP server work with?',
    answer:
      `Any app that connects to remote MCP servers, such as Claude and Claude Code, signs in at ${MCP_URL}. Any other client runs the @plunk/mcp package with a secret key.`,
  },
  {
    question: 'Can it set up a new project for me?',
    answer:
      'Yes, when you sign in. Ask for "a project for Acme that sends from example.com and welcomes everyone who signs up" and the agent creates the project, adds the domain, builds the workflow and gives you the DNS records to add at your domain provider.',
  },
  {
    question: 'Can an agent send email without asking me?',
    answer:
      'No. Sending a campaign, or an email to more than one recipient, prompts you through your MCP client and reports how many people it would reach. Enabling a workflow that sends email, or starting one for a contact, asks too. The model cannot supply that confirmation itself.',
  },
  {
    question: 'How do I stop an agent writing to my project at all?',
    answer:
      `Choose Read only when you sign in, or set PLUNK_READ_ONLY=true with a secret key. The tools that make changes are then never registered with the client, so they cannot be invoked even by name.`,
  },
  {
    question: 'Does it work with a self-hosted Plunk instance?',
    answer:
      'Yes. Set MCP_URI on your instance to sign in through your own address, or point the @plunk/mcp package at your API with PLUNK_API_URL.',
  },
];

const clients = [
  {
    id: 'claude',
    label: 'Claude',
    language: 'text',
    title: 'Settings → Connectors → Add custom connector',
    code: MCP_URL,
  },
  {
    id: 'claude-code',
    label: 'Claude Code',
    language: 'bash',
    title: 'Terminal, then /mcp to sign in',
    code: `claude mcp add --transport http plunk ${MCP_URL}`,
  },
  {
    id: 'secret-key',
    label: 'With a secret key',
    language: 'json',
    title: 'mcp.json',
    code: `{
  "mcpServers": {
    "plunk": {
      "command": "npx",
      "args": ["-y", "@plunk/mcp"],
      "env": {
        "PLUNK_API_KEY": "sk_your_key"
      }
    }
  }
}`,
  },
  {
    id: 'self-hosted',
    label: 'Self-hosted',
    language: 'json',
    title: 'mcp.json',
    code: `{
  "mcpServers": {
    "plunk": {
      "command": "npx",
      "args": ["-y", "@plunk/mcp"],
      "env": {
        "PLUNK_API_KEY": "sk_your_key",
        "PLUNK_API_URL": "https://api.your-domain.com"
      }
    }
  }
}`,
  },
];

/**
 * Only limits the server actually enforces, each shown as the moment it bites.
 */
const guardrails: Claim[] = [
  {
    title: 'Sends ask you first',
    copy: 'Campaigns, multi-recipient emails and workflows that send all prompt you with the number of people affected. The model cannot answer for you.',
    fragment: <McpConfirmFragment />,
  },
  {
    title: 'Broken workflows stay off',
    copy: 'Steps are checked before they are saved, and a workflow that would fail cannot be switched on.',
    fragment: <McpCheckFragment />,
  },
  {
    title: 'Test copies go to your team',
    copy: 'A campaign test can only be sent to members of the project. Any other address is refused.',
    fragment: <McpTestFragment />,
  },
];

const guardrailExtras: ChecklistItem[] = [
  {title: 'Read-only mode', description: 'Choose Read only when you sign in, and only the read tools exist.'},
  {title: 'Only the projects you pick', description: 'Grant all of them or a few, and disconnect the app at any time.'},
  {title: 'The account stays put', description: 'Billing, team members and API keys need the dashboard.'},
];

export default function MCPFeature() {
  const [activeClient, setActiveClient] = useState(clients[0]!);

  return (
    <>
      <NextSeo
        title="MCP Server - Connect Plunk to Claude, Cursor & AI Agents | Plunk"
        description="The official Plunk MCP server lets Claude, Cursor, and any MCP client send email, manage contacts, run campaigns, and build workflows in your project."
        canonical="https://www.useplunk.com/features/mcp"
        openGraph={{
          title: 'MCP Server - Plunk for AI Agents | Plunk',
          description:
            `Connect Plunk to Claude, Cursor, and any MCP client. ${TOOL_COUNT} tools for email, contacts, campaigns, segments, and workflows, with read-only mode and send confirmations built in.`,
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
          title={
            <>
              Give your agent
              <br />
              an email platform.
            </>
          }
          subtitle={`${TOOL_COUNT} tools for email, contacts, campaigns, workflows and domains. Sends still ask you first.`}
          docsHref={`${WIKI_URI}/mcp-server`}
          docsLabel={'MCP docs'}
          artifact={<AgentSnippet copy={exchange} />}
        />

        {/* Capabilities and the read/write split, as one table. */}
        <FeatureSection
          title={'What your agent can do'}
          intro={
            `${TOOL_COUNT} tools, grouped the way the dashboard is. Each is prefixed plunk_ in your client. Read-only mode registers the read column and nothing else.`
          }
        >
          <ToolGroups groups={toolGroups} writeNote={'off in read-only mode'} />
        </FeatureSection>

        <FeatureSection
          title={'Connected in a minute'}
          intro={'Add one address to your app and approve it in your browser. You choose which projects it can use and whether it can make changes.'}
        >
          <div className={'flex flex-wrap gap-2'}>
            {clients.map(client => {
              const on = client.id === activeClient.id;
              return (
                <button
                  key={client.id}
                  type={'button'}
                  onClick={() => setActiveClient(client)}
                  aria-pressed={on}
                  className={`rounded-full px-4 py-2 text-ui font-semibold transition ${
                    on
                      ? 'bg-neutral-900 text-white'
                      : 'border border-neutral-300 bg-white text-neutral-600 hover:border-neutral-900 hover:text-neutral-900'
                  }`}
                >
                  {client.label}
                </button>
              );
            })}
          </div>

          <div className={'mt-6'}>
            <CodeBlock language={activeClient.language} title={activeClient.title} code={activeClient.code} />
          </div>
        </FeatureSection>

        <FeatureHighlights
          title={'Guardrails'}
          intro={'Give the agent only the projects and access it needs. The server adds its own limits on top.'}
          claims={guardrails}
          extras={guardrailExtras}
        />

        <FAQSection faqs={faqs} schemaId={'faq-mcp'} />

        <FeatureCTA
          title={'Let your agent run your email.'}
          secondary={{href: `${WIKI_URI}/mcp-server`, label: 'Read the docs', external: true}}
        />

        <MoreFeatures current={'/features/mcp'} />
      </main>

      <Footer />
    </>
  );
}
