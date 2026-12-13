import {
  DURATION_UNITS,
  durationToMs,
  SEGMENT_OPERATORS,
  WORKFLOW_CONDITION_OPERATORS,
  WorkflowStepConfigSchemas,
} from '@plunk/shared';
import {describe, expect, it} from 'vitest';

import {FILTER_OPERATORS} from '../../apps/mcp/src/schemas.js';
import {CONDITION_OPERATORS, configProblem, DELAY_UNITS, MAX_DELAY} from '../../apps/mcp/src/tools/workflow-graph.js';

/**
 * The MCP server is published on its own and can't import @plunk/shared, so it keeps copies
 * of these rules. It lives here because the mcp test project runs without the platform.
 */
describe('MCP copies of the platform rules', () => {
  it('offers the operators the platform knows', () => {
    expect([...FILTER_OPERATORS].sort()).toEqual([...SEGMENT_OPERATORS].sort());
    expect([...CONDITION_OPERATORS].sort()).toEqual([...WORKFLOW_CONDITION_OPERATORS].sort());
    expect([...DELAY_UNITS].sort()).toEqual([...DURATION_UNITS].sort());
  });

  it('caps a delay where the platform does', () => {
    for (const unit of DURATION_UNITS) {
      expect(durationToMs(MAX_DELAY[unit], unit)).toBe(durationToMs(365, 'days'));
    }
  });

  const branch = {id: 'a', name: 'A', operator: 'equals', value: 1};
  const YEAR = 365 * 24 * 60 * 60;

  it.each([
    ['DELAY', 'delay', {amount: 365, unit: 'days'}, true],
    ['DELAY', 'delay', {amount: 366, unit: 'days'}, false],
    ['DELAY', 'delay', {amount: 0, unit: 'days'}, false],
    ['WAIT_FOR_EVENT', 'waitForEvent', {eventName: 'paid', timeout: 0}, true],
    ['WAIT_FOR_EVENT', 'waitForEvent', {eventName: 'paid', timeout: YEAR}, true],
    ['WAIT_FOR_EVENT', 'waitForEvent', {eventName: 'paid', timeout: YEAR + 1}, false],
    ['CONDITION', 'condition', {field: 'data.plan', operator: 'equals', value: 'pro'}, true],
    ['CONDITION', 'condition', {field: 'data.plan', operator: 'within', value: 1}, false],
    ['CONDITION', 'condition', {mode: 'multi', field: 'data.plan', branches: Array(20).fill(branch)}, true],
    ['CONDITION', 'condition', {mode: 'multi', field: 'data.plan', branches: Array(21).fill(branch)}, false],
    ['WEBHOOK', 'webhook', {url: 'https://acme.com', method: 'DELETE'}, true],
    ['WEBHOOK', 'webhook', {url: 'https://acme.com', method: 'HEAD'}, false],
    ['UPDATE_CONTACT', 'updateContact', {subscriptionAction: 'unsubscribe'}, true],
    ['UPDATE_CONTACT', 'updateContact', {subscriptionAction: 'none'}, false],
  ] as const)('agrees on a %s step: %s %j → %s', (type, schema, config, valid) => {
    expect(WorkflowStepConfigSchemas[schema].safeParse(config).success).toBe(valid);
    expect(configProblem(type, config) === undefined).toBe(valid);
  });
});
