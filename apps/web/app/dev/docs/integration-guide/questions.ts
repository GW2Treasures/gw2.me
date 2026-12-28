/** Answers by question id. Questions that are not relevant (or not answered yet) are not set. */
export type Answers = Partial<Record<QuestionId, string>>;

export type QuestionId = 'project' | 'platform' | 'goal' | 'login' | 'apiKey' | 'background' | 'library';

/**
 * Every listed question needs to be answered with one of the listed values.
 * Include `undefined` to also match if the question is not relevant.
 * This is plain data (instead of a function), so it can be passed to client components.
 */
export type Condition = { [id in QuestionId]?: (string | undefined)[] };

export interface QuestionOption {
  value: string,
  label: string,
  description: string,
}

export interface Question {
  id: QuestionId,
  label: string,
  /** Name of this question in the prompt */
  promptLabel: string,
  when?: Condition,
  options: QuestionOption[],
}

export const questions: Question[] = [
  {
    id: 'project',
    label: 'Are you starting a new app or adding gw2.me to an existing one?',
    promptLabel: 'Project',
    options: [
      { value: 'new', label: 'New app', description: 'There are no users or stored API keys yet.' },
      { value: 'existing', label: 'Existing app', description: 'The app already works and has users.' },
    ],
  },
  {
    id: 'platform',
    label: 'Where does your app run?',
    promptLabel: 'Platform',
    options: [
      { value: 'server', label: 'With a server', description: 'You run a backend that can keep secrets, even if the frontend is a single-page or native app.' },
      { value: 'client', label: 'Only in the browser', description: 'A static website or single-page app without its own backend.' },
      { value: 'native', label: 'Desktop or mobile app', description: 'Installed on the device of the user, without its own backend.' },
    ],
  },
  {
    id: 'goal',
    label: 'What do you want to use gw2.me for?',
    promptLabel: 'Use gw2.me for',
    options: [
      { value: 'api', label: 'Guild Wars 2 API access', description: 'Load account data without asking for an API key.' },
      { value: 'login', label: 'Login', description: 'Let users log in to your app with gw2.me.' },
      { value: 'both', label: 'Login and API access', description: 'Log in users and load their account data.' },
    ],
  },
  {
    id: 'login',
    label: 'Can users log in to your app without gw2.me?',
    promptLabel: 'Login without gw2.me',
    when: { platform: ['server'] },
    options: [
      { value: 'none', label: 'No', description: 'There is no login, or gw2.me is the only one.' },
      { value: 'other', label: 'Yes', description: 'Users can log in with a password, Discord or something else.' },
    ],
  },
  {
    id: 'apiKey',
    label: 'Can users enter an API key in your app?',
    promptLabel: 'Existing API key input',
    when: { project: ['existing'], goal: ['api', 'both'] },
    options: [
      { value: 'none', label: 'No API keys', description: 'Your app doesn\'t use API keys of users.' },
      { value: 'keep', label: 'Yes, keep it', description: 'API keys keep working alongside gw2.me.' },
      { value: 'replace', label: 'Yes, replace it', description: 'Move users to gw2.me, then remove API keys.' },
    ],
  },
  {
    id: 'background',
    label: 'Does your app load account data while the user is away?',
    promptLabel: 'Background access to account data',
    when: { platform: ['server'], goal: ['api', 'both'] },
    options: [
      { value: 'no', label: 'No', description: 'Data is only loaded while someone uses the app.' },
      { value: 'yes', label: 'Yes', description: 'Scheduled jobs load data in the background, for example to track history.' },
    ],
  },
  {
    id: 'library',
    label: 'Which library do you want to use for the authorization?',
    promptLabel: 'Library for the authorization',
    options: [
      { value: 'gw2me', label: '@gw2me/client (TypeScript)', description: 'The gw2.me client library, also works with JavaScript and without a build step. Handles the authorization and API access.' },
      { value: 'oauth', label: 'OAuth 2.0 library', description: 'Use a library that fits your language and tech stack. In TypeScript, you can combine it with @gw2me/client for API access.' },
    ],
  },
];

export function matches(condition: Condition | undefined, answers: Answers): boolean {
  return Object.entries(condition ?? {}).every(([id, values]) => values.includes(answers[id as QuestionId]));
}

export interface QuestionState {
  /** Valid answers to relevant questions */
  answers: Answers,
  /** Relevant questions up to (and including) the first unanswered question */
  visible: Question[],
  /** All relevant questions are answered */
  complete: boolean,
}

/** Drops unknown and irrelevant answers and determines which questions to show. */
export function getQuestionState(params: Pick<URLSearchParams, 'get'>): QuestionState {
  const answers: Answers = {};
  const visible: Question[] = [];

  for(const question of questions) {
    // conditions only depend on earlier questions
    if(!matches(question.when, answers)) {
      continue;
    }

    visible.push(question);

    const value = params.get(question.id);
    if(!question.options.some((option) => option.value === value)) {
      return { answers, visible, complete: false };
    }

    answers[question.id] = value!;
  }

  return { answers, visible, complete: true };
}

export interface GuideStep<Content> {
  id: string,
  title: string,
  when?: Condition,
  parts: GuidePart<Content>[],
}

export interface GuidePart<Content> {
  when?: Condition,
  /** The content only consists of list items. Consecutive parts with list items are combined into a single list. */
  listItems?: boolean,
  /** Shown on the page */
  content: Content,
  /** Markdown included in the prompt */
  prompt: string,
}

/** Group consecutive parts with list items, so they can be shown as a single list */
export function groupParts<Content>(parts: GuidePart<Content>[]): GuidePart<Content>[][] {
  const groups: GuidePart<Content>[][] = [];

  for(const part of parts) {
    const previous = groups.at(-1);

    if(part.listItems && previous?.[0].listItems) {
      previous.push(part);
    } else {
      groups.push([part]);
    }
  }

  return groups;
}

/** Get the steps (only including the relevant parts) for the answers */
export function getSteps<Content>(steps: GuideStep<Content>[], answers: Answers): GuideStep<Content>[] {
  return steps
    .filter((step) => matches(step.when, answers))
    .map((step) => ({ ...step, parts: step.parts.filter((part) => matches(part.when, answers)) }));
}

/**
 * Create the markdown version of the guide.
 * Contains the instructions if all questions are answered, otherwise explains how to answer them.
 */
export function createMarkdown(steps: GuideStep<unknown>[], params: URLSearchParams, url: URL): string {
  const { answers, visible, complete } = getQuestionState(params);

  if(complete) {
    return createPrompt(steps, answers);
  }

  const example = new URL(url);
  example.search = new URLSearchParams({ project: 'new', platform: 'server', goal: 'both', login: 'none', background: 'no', library: 'oauth' }).toString();

  return [
    '# Integration Guide',
    'Get the steps for adding gw2.me to a new or existing app. The steps depend on the app, so you have to answer some questions first.',
    [
      '1. Answer the questions below, in this order. Skip questions if their condition is not met. If you can\'t find the answer in the codebase, ask the developer.',
      `2. Open this page again with the answers as query parameters, for example <${example}>.`,
    ].join('\n'),
    'If an answer is missing or invalid, you get this page again.',
    // only show this if there are already some answers
    ...(questions.some(({ id }) => params.has(id)) ? [`**The answer to \`${visible.at(-1)!.id}\` is missing or invalid.**`] : []),
    ...questions.map(({ id, label, when, options }) => [
      `## \`${id}\``,
      '',
      label,
      ...(when ? ['', `Only answer this if ${describeCondition(when)}.`] : []),
      '',
      ...options.map((option) => `- \`${option.value}\`: ${option.label}. ${option.description}`),
    ].join('\n')),
  ].join('\n\n') + '\n';
}

function describeCondition(condition: Condition): string {
  return Object.entries(condition)
    .map(([id, values]) => `\`${id}\` is ${values.map((value) => `\`${value}\``).join(' or ')}`)
    .join(' and ');
}

/** Create the instructions for coding agents */
export function createPrompt(steps: GuideStep<unknown>[], answers: Answers): string {
  const facts = questions
    .filter(({ id }) => answers[id] !== undefined)
    .map(({ id, promptLabel, options }) => {
      const { label, description } = options.find(({ value }) => value === answers[id])!;
      return `- ${promptLabel}: ${label}. ${description}`;
    });

  const instructions = getSteps(steps, answers).map(({ title, parts }, index) => (
    `### ${index + 1}. ${title}\n\n${groupParts(parts).map((group) => group.map(({ prompt }) => prompt).join('\n')).join('\n\n')}`
  ));

  return [
    '# Add gw2.me to this app',
    'gw2.me is an OAuth 2.0 provider for Guild Wars 2. Users add their Guild Wars 2 API keys to gw2.me once and then authorize apps. Apps get short-lived Guild Wars 2 API subtokens and never see the API keys.',
    '## About this app',
    'These are the answers given in the Integration Guide. "You" and "your app" refer to the developer and this app.',
    facts.join('\n'),
    '## How to work',
    [
      '- Read the codebase first. Find the framework, how sessions, storage and configuration work, and where the Guild Wars 2 API is called. Follow the existing conventions.',
      '- If the codebase contradicts the answers above, stop and ask.',
      '- Only the developer can register the app on gw2.me. Ask for the client ID when you need it and use a placeholder until then.',
      '- Never put secrets, access tokens, refresh tokens, subtokens or API keys in source control, logs or URLs.',
      '- Don\'t guess endpoints or parameters. If something is missing here, read the documentation linked below (available as markdown).',
      '- Code examples show the calls to make, adapt them to this app.',
      '- The steps only cover the basics. Also handle edge cases that are specific to this app.',
    ].join('\n'),
    '## Steps',
    ...instructions,
    '## Reference',
    [
      '- Documentation: https://gw2.me/dev/docs.md',
      '- List of all pages: https://gw2.me/llms.txt',
      '- Authorization Server Metadata: https://gw2.me/.well-known/oauth-authorization-server',
      '- Authorization and token requests: https://gw2.me/dev/docs/access-tokens.md',
      '- Refreshing and revoking tokens: https://gw2.me/dev/docs/refresh-tokens.md',
      '- Scopes: https://gw2.me/dev/docs/scopes.md',
      '- Users: https://gw2.me/dev/docs/users.md',
      '- Accounts and subtokens: https://gw2.me/dev/docs/gw2-api.md',
      '- Branding: https://gw2.me/dev/docs/branding.md',
    ].join('\n'),
    '## When you are done',
    'Run the existing checks of the project. Then summarize what you changed, what you could not test, and what the developer still has to do (for example registering the app or setting environment variables).',
  ].join('\n\n') + '\n';
}
