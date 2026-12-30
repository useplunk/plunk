import {VALUELESS_OPERATORS} from '@plunk/shared';
import type {WorkflowWithDetails} from '@plunk/types';

import {ink} from './tone';

export type WorkflowStepDetails = WorkflowWithDetails['steps'][number];

type Config = Record<string, unknown>;

export interface ConditionBranch {
  id: string;
  name: string;
  operator: string;
  value: unknown;
}

/** A way out of a step: one for most steps, one per branch for a condition, none for an exit. */
export interface StepSlot {
  id: string;
  /** The branch a transition from this slot has to name; null when the step has a single way out. */
  branch: string | null;
  label: string;
  color: string;
  priority: number;
  isConnected: boolean;
}

const NEUTRAL_COLOR = ink('#94a3b8');
const DEFAULT_BRANCH_COLOR = ink('#64748b');
const BRANCH_COLORS = ['#16a34a', '#dc2626', '#2563eb', '#d97706', '#7c3aed', '#0891b2', '#be185d', '#059669'].map(ink);

const isRecord = (value: unknown): value is Config =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function stepConfig(step: {config: unknown}): Config {
  return isRecord(step.config) ? step.config : {};
}

/** The field a condition checks. Steps saved by older versions hold `{field, type}` instead of the name. */
export function conditionField(config: Config): string {
  const field = isRecord(config.field) ? config.field.field : config.field;
  return field ? String(field) : '';
}

/** The branches of a multi-branch condition, without the default one; null for a yes/no condition. */
export function conditionBranches(config: Config): ConditionBranch[] | null {
  if (config.mode !== 'multi') return null;
  const branches = Array.isArray(config.branches) ? config.branches.filter(isRecord) : [];
  return branches.map(branch => ({
    id: String(branch.id),
    name: String(branch.name ?? ''),
    operator: String(branch.operator ?? 'equals'),
    value: branch.value,
  }));
}

/** The branch a transition belongs to, when it leaves a condition. */
export function transitionBranch(transition: {condition: unknown}): string | null {
  return isRecord(transition.condition) && 'branch' in transition.condition
    ? String(transition.condition.branch)
    : null;
}

function declaredBranches(config: Config): {id: string; label: string; color: string}[] {
  const branches = conditionBranches(config);
  if (!branches) {
    return [
      {id: 'yes', label: 'Yes', color: BRANCH_COLORS[0]!},
      {id: 'no', label: 'No', color: BRANCH_COLORS[1]!},
    ];
  }
  return [
    ...branches.map(({id, name}, index) => ({
      id,
      label: name || id,
      color: BRANCH_COLORS[index % BRANCH_COLORS.length]!,
    })),
    {id: 'default', label: 'Default', color: DEFAULT_BRANCH_COLOR},
  ];
}

/**
 * The ways out of a step. A condition also keeps a slot for each branch that is still connected but
 * no longer configured, so its connection has somewhere to start.
 */
export function stepSlots(step: WorkflowStepDetails): StepSlot[] {
  if (step.type === 'EXIT') return [];

  const transitions = step.outgoingTransitions;
  if (step.type !== 'CONDITION') {
    const isConnected = transitions.length > 0;
    return [{id: 'out', branch: null, label: '', color: NEUTRAL_COLOR, priority: 0, isConnected}];
  }

  const declared = declaredBranches(stepConfig(step));
  const connected = new Set(transitions.map(transitionBranch).filter(branch => branch !== null));
  const leftover = [...connected].filter(id => !declared.some(branch => branch.id === id));

  return [
    ...declared.map((branch, priority) => ({
      ...branch,
      branch: branch.id,
      priority,
      isConnected: connected.has(branch.id),
    })),
    ...leftover.map(id => ({id, branch: id, label: id, color: NEUTRAL_COLOR, priority: 0, isConnected: true})),
  ];
}

/** The steps that can be reached from a step, itself included. */
export function reachableSteps(steps: WorkflowStepDetails[], fromStepId: string): WorkflowStepDetails[] {
  const byId = new Map(steps.map(step => [step.id, step]));
  const reached = new Set<string>();
  const queue = [fromStepId];

  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    if (reached.has(id)) continue;
    reached.add(id);
    queue.push(...(byId.get(id)?.outgoingTransitions ?? []).map(transition => transition.toStepId));
  }

  return steps.filter(step => reached.has(step.id));
}

/**
 * The steps a step can be connected to as they are: those nothing leads to yet. Steps that lead
 * back to it are left out, because connecting them would close a loop.
 */
export function unconnectedSteps(steps: WorkflowStepDetails[], fromStepId: string): WorkflowStepDetails[] {
  return steps.filter(
    step =>
      step.type !== 'TRIGGER' &&
      step.incomingTransitions.length === 0 &&
      !reachableSteps(steps, step.id).some(reached => reached.id === fromStepId),
  );
}

/** The slot a new connection would use, or null when the connection isn't allowed. */
export function connectableSlot(
  steps: WorkflowStepDetails[],
  {source, target, sourceHandle}: {source: string | null; target: string | null; sourceHandle?: string | null},
): StepSlot | null {
  const from = steps.find(step => step.id === source);
  const to = steps.find(step => step.id === target);
  if (!from || !to) return null;

  const slot = stepSlots(from).find(candidate => candidate.id === sourceHandle);
  if (!slot || slot.isConnected) return null;

  const closesLoop = reachableSteps(steps, to.id).some(step => step.id === from.id);
  return closesLoop ? null : slot;
}

/** What is missing from a step's own settings. */
export function configProblems(step: WorkflowStepDetails): string[] {
  const config = stepConfig(step);

  switch (step.type) {
    case 'SEND_EMAIL':
      return step.templateId ? [] : ['is missing an email template'];

    case 'DELAY':
      return config.amount && config.unit ? [] : ['is missing delay configuration (amount or unit)'];

    case 'CONDITION': {
      const field = conditionField(config);
      const branches = conditionBranches(config);
      if (branches) {
        return [
          ...(field ? [] : ['is missing condition field']),
          ...(branches.length > 0 ? [] : ['needs at least one branch']),
        ];
      }
      if (!field || !config.operator) return ['is missing condition configuration (field or operator)'];
      const needsValue = !(VALUELESS_OPERATORS as readonly string[]).includes(String(config.operator));
      return needsValue && (config.value ?? '') === '' ? ['is missing a value for the condition'] : [];
    }

    case 'WAIT_FOR_EVENT':
      return config.eventName ? [] : ['is missing event name'];

    case 'WEBHOOK':
      return config.url ? [] : ['is missing webhook URL'];

    case 'UPDATE_CONTACT': {
      const hasUpdates = isRecord(config.updates) && Object.keys(config.updates).length > 0;
      const changesSubscription = (config.subscriptionAction ?? 'none') !== 'none';
      return hasUpdates || changesSubscription ? [] : ['is missing contact updates or a subscription action'];
    }

    default:
      return [];
  }
}

function connectionProblems(step: WorkflowStepDetails): string[] {
  if (step.type === 'TRIGGER' || step.type === 'EXIT') return [];
  if (step.incomingTransitions.length === 0 && step.outgoingTransitions.length === 0) {
    return ['is not connected to the workflow'];
  }
  if (step.type !== 'CONDITION') return [];

  const open = stepSlots(step).filter(slot => !slot.isConnected);
  return open.length > 0 ? [`is missing connections for: ${open.map(slot => slot.label).join(', ')}`] : [];
}

/** Everything that has to be fixed before a workflow can be enabled, ready to show. */
export function workflowProblems(steps: WorkflowStepDetails[]): string[] {
  return [
    ...(steps.some(step => step.type === 'TRIGGER') ? [] : ['Workflow must have a trigger step']),
    ...steps.flatMap(step =>
      [...configProblems(step), ...connectionProblems(step)].map(problem => `"${step.name}" step ${problem}`),
    ),
  ];
}
