import {type Edge, MarkerType, type Node} from '@xyflow/react';

import {type StepSlot, stepSlots, transitionBranch, type WorkflowStepDetails} from '../../../lib/workflowGraph';

import {layoutNodes} from './layout';
import {type AddStepNodeType, type StepNodeType, TARGET_HANDLE_ID} from './nodes';
import type {WorkflowEdgeType} from './WorkflowEdge';

const LINE = {
  targetHandle: TARGET_HANDLE_ID,
  markerEnd: {type: MarkerType.ArrowClosed, color: 'var(--flow-line)', width: 20, height: 20},
};

/** Where a new step goes: at the end of a path, or between two connected steps. */
export type InsertionPoint = {fromStepId: string; slot: StepSlot} | {transitionId: string};

export interface FlowActions {
  onEdit: (step: WorkflowStepDetails) => void;
  onDelete: (step: WorkflowStepDetails) => void;
  onAdd: (at: InsertionPoint) => void;
  onDisconnect: (transitionId: string) => void;
}

/** A workflow as React Flow draws it: the steps, their connections, and a + on every open slot. */
export function workflowFlow(steps: WorkflowStepDetails[], actions: FlowActions): {nodes: Node[]; edges: Edge[]} {
  const stepNodes: StepNodeType[] = steps.map(step => ({
    id: step.id,
    type: 'step',
    position: {x: 0, y: 0},
    data: {
      step,
      onEdit: () => actions.onEdit(step),
      onDelete: step.type === 'TRIGGER' ? undefined : () => actions.onDelete(step),
    },
  }));
  const addNodes: AddStepNodeType[] = [];
  const edges: (Edge | WorkflowEdgeType)[] = [];

  for (const step of steps) {
    const slots = stepSlots(step);

    for (const transition of step.outgoingTransitions) {
      const branch = transitionBranch(transition);
      const slot = slots.find(candidate => candidate.branch === branch);
      edges.push({
        ...LINE,
        id: transition.id,
        type: 'workflow',
        source: step.id,
        target: transition.toStepId,
        sourceHandle: slot?.id,
        style: {stroke: 'var(--flow-line)', strokeWidth: 2},
        data: {
          label: slot?.label,
          color: slot?.color,
          onInsert: () => actions.onAdd({transitionId: transition.id}),
          onDisconnect: () => actions.onDisconnect(transition.id),
        },
      });
    }

    for (const slot of slots.filter(candidate => !candidate.isConnected)) {
      const id = `${step.id}-add-${slot.id}`;
      addNodes.push({
        id,
        type: 'addStep',
        position: {x: 0, y: 0},
        data: {label: slot.label, onClick: () => actions.onAdd({fromStepId: step.id, slot})},
      });
      edges.push({
        ...LINE,
        id: `${id}-edge`,
        type: 'smoothstep',
        source: step.id,
        target: id,
        sourceHandle: slot.id,
        style: {stroke: 'var(--flow-line)', strokeWidth: 2, strokeDasharray: '5,5'},
        label: slot.label || undefined,
        labelStyle: {fill: slot.color, fontWeight: 600, fontSize: 12},
        labelBgStyle: {fill: 'var(--color-white)', fillOpacity: 0.95},
        labelBgPadding: [8, 4],
        labelBgBorderRadius: 4,
      });
    }
  }

  return {nodes: layoutNodes([...stepNodes, ...addNodes], edges), edges};
}
