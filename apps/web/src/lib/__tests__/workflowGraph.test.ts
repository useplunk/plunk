import {describe, expect, it} from 'vitest';

import {
  connectableSlot,
  stepSlots,
  unconnectedSteps,
  type WorkflowStepDetails,
  workflowProblems,
} from '../workflowGraph';

type Link = [from: string, to: string, branch?: string];

/** A workflow as the API returns it, from its steps and the connections between them. */
function workflow(steps: Record<string, Partial<WorkflowStepDetails>>, links: Link[] = []): WorkflowStepDetails[] {
  const transitions = links.map(([fromStepId, toStepId, branch], index) => ({
    id: `t${index}`,
    fromStepId,
    toStepId,
    condition: branch ? {branch} : null,
  }));
  return Object.entries(steps).map(
    ([id, step]) =>
      ({
        id,
        name: id,
        config: {},
        templateId: null,
        outgoingTransitions: transitions.filter(transition => transition.fromStepId === id),
        incomingTransitions: transitions.filter(transition => transition.toStepId === id),
        ...step,
      }) as unknown as WorkflowStepDetails,
  );
}

const TRIGGER = {type: 'TRIGGER'} as const;
const DELAY = {type: 'DELAY', config: {amount: 1, unit: 'days'}} as const;
const EXIT = {type: 'EXIT'} as const;
const YES_NO = {type: 'CONDITION', config: {field: 'data.plan', operator: 'equals', value: 'pro'}} as const;

const slotOf = (steps: WorkflowStepDetails[], id: string) =>
  stepSlots(steps.find(step => step.id === id)!).map(slot => [slot.branch, slot.isConnected]);

describe('stepSlots', () => {
  it('gives a step one way out and an exit none', () => {
    const steps = workflow({wait: DELAY, end: EXIT}, [['wait', 'end']]);

    expect(slotOf(steps, 'wait')).toEqual([[null, true]]);
    expect(slotOf(steps, 'end')).toEqual([]);
  });

  it('gives a yes/no condition a way out for each answer', () => {
    const steps = workflow({check: YES_NO, end: EXIT}, [['check', 'end', 'yes']]);

    expect(slotOf(steps, 'check')).toEqual([
      ['yes', true],
      ['no', false],
    ]);
  });

  it('keeps the connection of a branch that was removed from the condition', () => {
    const check: Partial<WorkflowStepDetails> = {
      type: 'CONDITION',
      config: {mode: 'multi', field: 'data.plan', branches: [{id: 'pro', name: 'Pro'}]},
    };
    const steps = workflow({check, end: EXIT}, [['check', 'end', 'removed']]);

    expect(slotOf(steps, 'check')).toEqual([
      ['pro', false],
      ['default', false],
      ['removed', true],
    ]);
  });
});

describe('connecting steps', () => {
  const steps = workflow({start: TRIGGER, a: DELAY, b: DELAY, c: DELAY, loose: EXIT}, [
    ['start', 'a'],
    ['a', 'b'],
    ['b', 'c'],
  ]);

  it('connects a free way out to another step', () => {
    expect(connectableSlot(steps, {source: 'c', target: 'loose', sourceHandle: 'out'})?.id).toBe('out');
  });

  it('refuses a way out that is taken, and a connection that closes a loop', () => {
    expect(connectableSlot(steps, {source: 'a', target: 'loose', sourceHandle: 'out'})).toBeNull();
    expect(connectableSlot(steps, {source: 'c', target: 'a', sourceHandle: 'out'})).toBeNull();
    expect(connectableSlot(steps, {source: 'c', target: 'c', sourceHandle: 'out'})).toBeNull();
  });

  it('offers only the steps nothing leads to, without those that lead back', () => {
    const open = workflow({start: TRIGGER, head: DELAY, tail: DELAY, loose: EXIT}, [['head', 'tail']]);

    expect(unconnectedSteps(open, 'tail').map(step => step.id)).toEqual(['loose']);
    expect(unconnectedSteps(open, 'start').map(step => step.id)).toEqual(['head', 'loose']);
  });
});

describe('workflowProblems', () => {
  it('finds nothing wrong with a complete workflow', () => {
    const steps = workflow({start: TRIGGER, check: YES_NO, wait: DELAY, end: EXIT}, [
      ['start', 'check'],
      ['check', 'wait', 'yes'],
      ['check', 'end', 'no'],
    ]);

    expect(workflowProblems(steps)).toEqual([]);
  });

  it('names the step and what it still needs', () => {
    const steps = workflow({start: TRIGGER, mail: {type: 'SEND_EMAIL'}, check: YES_NO, alone: DELAY, end: EXIT}, [
      ['start', 'mail'],
      ['mail', 'check'],
      ['check', 'end', 'yes'],
    ]);

    expect(workflowProblems(steps)).toEqual([
      '"mail" step is missing an email template',
      '"check" step is missing connections for: No',
      '"alone" step is not connected to the workflow',
    ]);
  });

  it('needs a value only for the operators that compare with one', () => {
    const check = (config: object) => workflow({check: {type: 'CONDITION', config: {field: 'data.seats', ...config}}});
    const problems = (config: object) => workflowProblems(check(config)).filter(problem => problem.includes('a value'));

    expect(problems({operator: 'equals'})).toHaveLength(1);
    expect(problems({operator: 'equals', value: 0})).toEqual([]);
    expect(problems({operator: 'exists'})).toEqual([]);
  });

  it('asks for a trigger', () => {
    expect(workflowProblems(workflow({end: EXIT}))).toEqual(['Workflow must have a trigger step']);
  });
});
