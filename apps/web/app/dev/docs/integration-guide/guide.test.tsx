import { describe, expect, it, vi } from 'vitest';
import { type Answers, createMarkdown, createPrompt, getQuestionState, getSteps, questions } from './questions';
import { steps } from './steps';

vi.mock('@/components/Layout/Code', () => ({ Code: () => null }));
vi.mock('@/components/Layout/Highlight', () => ({ Highlight: () => null }));

/** Get all possible combinations of answers */
function getAllAnswers(answers: Answers = {}): Answers[] {
  const { visible, complete } = getQuestionState(new URLSearchParams(answers));

  if(complete) {
    return [answers];
  }

  const { id, options } = visible.at(-1)!;
  return options.flatMap(({ value }) => getAllAnswers({ ...answers, [id]: value }));
}

const allAnswers = getAllAnswers().map((answers) => [new URLSearchParams(answers).toString(), answers] as const);

describe('getQuestionState', () => {
  it('only shows the first question without answers', () => {
    const { answers, visible, complete } = getQuestionState(new URLSearchParams());

    expect(answers).toStrictEqual({});
    expect(visible).toStrictEqual([questions[0]]);
    expect(complete).toBe(false);
  });

  it('ignores invalid answers', () => {
    const { answers, visible, complete } = getQuestionState(new URLSearchParams('project=invalid&platform=server'));

    expect(answers).toStrictEqual({});
    expect(visible).toHaveLength(1);
    expect(complete).toBe(false);
  });

  it('drops answers to irrelevant questions', () => {
    const { answers, complete } = getQuestionState(new URLSearchParams('project=new&platform=client&goal=login&login=other&apiKey=keep&library=oauth'));

    expect(answers).toStrictEqual({ project: 'new', platform: 'client', goal: 'login', library: 'oauth' });
    expect(complete).toBe(true);
  });
});

describe('steps', () => {
  const getIds = (answers: Answers) => getSteps(steps, answers).map(({ id }) => id);

  it.each(allAnswers)('has complete steps for %s', (_, answers) => {
    const visibleSteps = getSteps(steps, answers);

    expect(visibleSteps.every(({ parts }) => parts.length > 0)).toBe(true);

    // exactly one example for the authorization request
    const authorize = visibleSteps.find(({ id }) => id === 'authorize')!;
    expect(authorize.parts.filter(({ prompt }) => prompt.includes('```'))).toHaveLength(1);

    // prompts are used as React keys
    for(const { parts } of visibleSteps) {
      expect(new Set(parts.map(({ prompt }) => prompt)).size).toBe(parts.length);
    }

    expect(createPrompt(steps, answers)).not.toMatch(/undefined|\[object/);
  });

  it('only includes API key steps for apps with API keys', () => {
    const app: Answers = { project: 'existing', platform: 'client', goal: 'api' };

    expect(getIds({ ...app, apiKey: 'none' })).not.toContain('api-keys');
    expect(getIds({ ...app, apiKey: 'keep' })).toContain('api-keys');
    expect(getIds({ ...app, apiKey: 'replace' })).toContain('migrate-api-keys');
    expect(getIds({ ...app, apiKey: 'replace' })).not.toContain('api-keys');
  });

  it.each(allAnswers)('refreshes and revokes tokens if they are used after the login for %s', (_, answers) => {
    const prompt = createPrompt(steps, answers);
    const usesApi = answers.goal !== 'login';

    expect(prompt.includes('grant_type=refresh_token')).toBe(usesApi);

    // only public apps need DPoP to get a refresh token
    expect(/dpop/i.test(prompt)).toBe(usesApi && answers.platform !== 'server');

    if(usesApi || answers.platform === 'server') {
      expect(prompt).toContain('https://gw2.me/api/token/revoke');
    }
  });

  it('combines the test cases into a single list', () => {
    const prompt = createPrompt(steps, { project: 'existing', platform: 'server', goal: 'both', login: 'other', apiKey: 'keep', background: 'no', library: 'gw2me' });
    const testCases = prompt.slice(prompt.indexOf('- Connect for the first time'), prompt.indexOf('Remind the developer to add an image')).trim();

    expect(testCases).toContain('existing API key');
    expect(testCases.split('\n').every((line) => line.startsWith('- '))).toBe(true);
  });

  it('supports other logins in new apps', () => {
    const app: Answers = { project: 'new', platform: 'server', goal: 'both', background: 'no', library: 'gw2me' };

    expect(createPrompt(steps, { ...app, login: 'other' })).toContain('connect the gw2.me user to the current account');
    expect(createPrompt(steps, { ...app, login: 'none' })).not.toContain('connect the gw2.me user to the current account');
  });

  it('never mentions client secrets setup for public apps', () => {
    const prompt = createPrompt(steps, { project: 'new', platform: 'client', goal: 'api', library: 'oauth' });

    expect(prompt).not.toContain('GW2ME_CLIENT_SECRET');
  });

  it.each(allAnswers)('only explains browser setup for client apps for %s', (_, answers) => {
    const prompt = createPrompt(steps, answers);
    const isClient = answers.platform === 'client';

    expect(prompt.includes('Without a build step')).toBe(isClient && answers.library === 'gw2me');
    expect(prompt.includes('cdn.jsdelivr.net')).toBe(isClient && answers.library === 'gw2me');
    expect(prompt.includes('Content Security Policy')).toBe(isClient);
    expect(prompt.includes('`https://gw2.me` and `https://api.guildwars2.com`')).toBe(isClient && answers.goal !== 'login');
  });

  it('only requests identify if the user id is required', () => {
    const getAuthorize = (answers: Answers) => getSteps(steps, answers).find(({ id }) => id === 'authorize')!.parts.at(-1)!.prompt;
    const server: Answers = { platform: 'server', goal: 'api', library: 'gw2me' };

    expect(getAuthorize({ ...server, project: 'new', login: 'none', background: 'no' })).not.toContain('Scope.Identify');
    expect(getAuthorize({ ...server, project: 'new', login: 'none', background: 'yes' })).toContain('Scope.Identify');
    expect(getAuthorize({ ...server, project: 'existing', login: 'other', apiKey: 'none', background: 'yes' })).not.toContain('Scope.Identify');
  });
});

describe('createMarkdown', () => {
  const url = new URL('https://gw2.me/dev/docs/integration-guide.md');

  it('explains the questions without answers', () => {
    const markdown = createMarkdown(steps, new URLSearchParams(), url);

    for(const { id } of questions) {
      expect(markdown).toContain(`## \`${id}\``);
    }

    expect(markdown).toContain('Only answer this if `project` is `existing` and `goal` is `api` or `both`.');
    expect(markdown).not.toMatch(/undefined|missing or invalid\.\*\*/);
  });

  it('links to an example with complete answers', () => {
    const example = createMarkdown(steps, new URLSearchParams(), url).match(/<(https:[^>]+)>/)![1];

    expect(getQuestionState(new URL(example).searchParams).complete).toBe(true);
  });

  it('shows which answer is missing', () => {
    expect(createMarkdown(steps, new URLSearchParams('project=new&platform=invalid'), url)).toContain('**The answer to `platform` is missing or invalid.**');
  });

  it('returns the prompt if all questions are answered', () => {
    const answers: Answers = { project: 'new', platform: 'client', goal: 'login', library: 'oauth' };

    expect(createMarkdown(steps, new URLSearchParams(answers), url)).toBe(createPrompt(steps, answers));
  });
});
