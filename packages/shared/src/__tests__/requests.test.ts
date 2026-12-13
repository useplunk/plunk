import {describe, expect, it} from 'vitest';

import {CampaignSchemas, ContactSchemas, SegmentSchemas, TemplateSchemas, WorkflowSchemas} from '../schemas/index.js';

const template = {name: 'Welcome', subject: 'Hi', body: '<p>Hi</p>', from: 'a@acme.com'};
const step = {type: 'DELAY', name: 'Wait', position: {x: 0, y: 0}, config: {amount: 1, unit: 'days'}};
const long = 'x'.repeat(600);

/**
 * The API takes these bodies from integrations we can't see, so a stricter rule here breaks them.
 */
describe('request bodies integrations rely on', () => {
  it.each([
    ['a template with a long name and no description', TemplateSchemas.create, {...template, name: long, description: null}],
    ['a template with empty optional fields', TemplateSchemas.create, {...template, fromName: '', replyTo: ''}],
    ['a segment with a long name', SegmentSchemas.create, {name: long, description: long, type: 'STATIC'}],
    ['more than 500 members', SegmentSchemas.addMembers, {emails: Array(501).fill('a@acme.com')}],
    ['"true" for createMissing', SegmentSchemas.addMembers, {emails: ['a@acme.com'], createMissing: 'true'}],
    ['null settings on a workflow', WorkflowSchemas.create, {name: long, eventName: 'signup', enabled: null, allowReentry: null}],
    ['a step without a template', WorkflowSchemas.addStep, {...step, templateId: null}],
    ['a campaign update that clears its segment', CampaignSchemas.update, {segmentId: null, audienceCondition: null}],
    ['a campaign sent now', CampaignSchemas.send, {scheduledFor: null}],
    ['a campaign scheduled by timestamp', CampaignSchemas.send, {scheduledFor: 1800000000000}],
  ])('takes %s', (_name, schema, body) => {
    expect(schema.safeParse(body).success).toBe(true);
  });

  it('leaves the subscription alone unless the request sets it', () => {
    expect(ContactSchemas.create.parse({email: 'a@acme.com'}).subscribed).toBeUndefined();
    expect(ContactSchemas.create.parse({email: 'a@acme.com', subscribed: null}).subscribed).toBeUndefined();
    expect(ContactSchemas.create.parse({email: 'a@acme.com', subscribed: false}).subscribed).toBe(false);
  });
});

describe('request bodies that can only fail', () => {
  it.each([
    ['a contact without an address', ContactSchemas.create, {email: ' '}],
    ['a template without a sender', TemplateSchemas.create, {...template, from: undefined}],
    ['a step without config', WorkflowSchemas.addStep, {...step, config: null}],
    ['an empty member list', SegmentSchemas.addMembers, {emails: []}],
    ['a scheduled workflow, which nothing runs', WorkflowSchemas.update, {triggerType: 'SCHEDULE'}],
  ])('refuses %s', (_name, schema, body) => {
    expect(schema.safeParse(body).success).toBe(false);
  });
});
