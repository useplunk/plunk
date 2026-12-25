/** What an AI app can set up, in the user's words and in the prompt's. */
export const GOALS = [
  {
    id: 'welcome',
    label: 'Welcome emails',
    prompt:
      'Welcome emails: one when someone signs up and one a few days later, in a workflow that starts on the event "user.signed-up". If you’re in my codebase, add the call that tracks that event.',
  },
  {
    id: 'app',
    label: 'App emails',
    prompt:
      'App emails: a transactional template for each email my product needs, such as password resets and receipts. If you’re in my codebase, send them through Plunk’s API with the secret key in PLUNK_API_KEY.',
  },
  {
    id: 'newsletter',
    label: 'Newsletter',
    prompt: 'Newsletter: a first campaign to everyone who is subscribed, as a draft.',
  },
  {
    id: 'move',
    label: 'Move from another tool',
    prompt:
      'Move from my current email tool: ask me for its templates and automations and rebuild them here. I’ll import the contacts in Plunk myself.',
  },
] as const;

export type Goal = (typeof GOALS)[number]['id'];

interface Setup {
  project: string;
  domain: {name: string; verified: boolean} | undefined;
  goals: ReadonlySet<Goal>;
}

/**
 * The prompt that has an AI app set up the whole project. Plunk refuses a template or campaign from a domain
 * that isn't verified yet, so until then the app writes the emails in the chat.
 */
export function setupPrompt({project, domain, goals}: Setup): string {
  const chosen = GOALS.filter(({id}) => goals.has(id)).map(({prompt}) => `- ${prompt}`);

  const meanwhile =
    'Plunk only accepts templates and campaigns from a verified domain, so write the emails here in the chat while we wait. Check the domain when I say the records are in, then create everything.';
  let sender: string;
  if (!domain) {
    sender = `I haven’t added a sending domain yet. Ask me which one to use, add it and give me its DNS records. ${meanwhile}`;
  } else if (domain.verified) {
    sender = `Send from ${domain.name}. It’s verified.`;
  } else {
    sender = `I’ll send from ${domain.name}. It’s added, but its DNS records aren’t verified yet. ${meanwhile}`;
  }

  return [
    `Set up email for my product in my Plunk project "${project}".`,
    'First learn what we do and how we write: read my codebase if you’re in it, or else my website. Ask me what you can’t find.',
    sender,
    ['Set up:', ...(chosen.length > 0 ? chosen : ['- Ask me which emails I need, and suggest a few.'])].join('\n'),
    [
      'Along the way:',
      '- Show me each email before you create it.',
      '- Keep workflows off and campaigns as drafts, and don’t send anything. I’ll do that myself.',
      '- Never ask me to paste a secret key in the chat.',
    ].join('\n'),
    'At the end, list what you made and what I still have to do.',
  ].join('\n\n');
}
