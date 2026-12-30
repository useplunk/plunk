import '@xyflow/react/dist/style.css';

import type {WorkflowStep} from '@plunk/db';
import type {WorkflowSchemas} from '@plunk/shared';
import {ConfirmDialog, Dialog, DialogContent, DialogTitle, useIsDark} from '@plunk/ui';
import {
  Background,
  type Connection,
  ConnectionLineType,
  Controls,
  type Edge,
  MiniMap,
  Panel,
  ReactFlow,
} from '@xyflow/react';
import {Lightbulb, Maximize2, Minimize2, Unlink, Workflow} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import {toast} from 'sonner';

import {errorText, network} from '../../../lib/network';
import {
  connectableSlot,
  reachableSteps,
  type StepSlot,
  unconnectedSteps,
  type WorkflowStepDetails,
} from '../../../lib/workflowGraph';
import {STEP_TYPES, type StepType} from '../stepTypes';

import {AddStepDialog} from './AddStepDialog';
import {type InsertionPoint, workflowFlow} from './flow';
import {nodeTypes} from './nodes';
import {RemoveStepDialog} from './RemoveStepDialog';
import {WorkflowEdge} from './WorkflowEdge';

const edgeTypes = {workflow: WorkflowEdge};

type OpenDialog =
  | {type: 'add'; at: InsertionPoint}
  | {type: 'remove'; step: WorkflowStepDetails}
  | {type: 'disconnect'; transitionId: string};

interface WorkflowBuilderProps {
  workflowId: string;
  steps: WorkflowStepDetails[];
  /** Resolves once `steps` has what was changed. */
  onUpdate: () => Promise<unknown>;
  onEditStep: (step: Pick<WorkflowStep, 'id' | 'type'>) => void;
}

/** The workflow as a diagram, where steps are added, connected and removed. */
export function WorkflowBuilder({workflowId, steps, onUpdate, onEditStep}: WorkflowBuilderProps) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const isDark = useIsDark();
  const expandButton = useRef<HTMLButtonElement>(null);

  const {nodes, edges} = useMemo(
    () =>
      workflowFlow(steps, {
        onEdit: onEditStep,
        onDelete: step => setDialog({type: 'remove', step}),
        onAdd: at => setDialog({type: 'add', at}),
        onDisconnect: transitionId => setDialog({type: 'disconnect', transitionId}),
      }),
    [steps, onEditStep],
  );

  const transitions = steps.flatMap(step => step.outgoingTransitions);

  /** Runs a change and refetches the workflow. False when the change failed. */
  const change = async (action: () => Promise<unknown>, doneText: string, failedText: string) => {
    try {
      await action();
      toast.success(doneText);
      await onUpdate();
      return true;
    } catch (error) {
      toast.error(errorText(error, failedText));
      // A change of several requests can have been partly made
      void onUpdate();
      return false;
    }
  };

  const postTransition = (fromStepId: string, slot: StepSlot, toStepId: string) =>
    network.fetch<unknown, typeof WorkflowSchemas.createTransition>('POST', `/workflows/${workflowId}/transitions`, {
      fromStepId,
      toStepId,
      condition: slot.branch ? {branch: slot.branch} : null,
      priority: slot.priority,
    });

  const connect = async (fromStepId: string, slot: StepSlot, toStepId: string) => {
    const connected = await change(
      () => postTransition(fromStepId, slot, toStepId),
      'Steps connected',
      'Couldn’t connect those steps. Try again.',
    );
    if (connected) setDialog(null);
  };

  const createStep = async (at: InsertionPoint, type: StepType) => {
    const step = {type, name: `New ${STEP_TYPES[type].label.toLowerCase()}`, position: {x: 0, y: 0}, config: {}};
    let created: WorkflowStep | undefined;

    const added = await change(
      async () => {
        if ('transitionId' in at) {
          created = await network.fetch<WorkflowStep, typeof WorkflowSchemas.insertStep>(
            'POST',
            `/workflows/${workflowId}/transitions/${at.transitionId}/insert-step`,
            step,
          );
        } else {
          created = await network.fetch<WorkflowStep, typeof WorkflowSchemas.addStep>(
            'POST',
            `/workflows/${workflowId}/steps`,
            // The API would connect it without the branch
            {...step, autoConnect: false},
          );
          await postTransition(at.fromStepId, at.slot, created.id);
        }
      },
      'Step added',
      'Couldn’t add the step. Try again.',
    );

    if (added && created) {
      setDialog(null);
      onEditStep(created);
    }
  };

  const isValidConnection = (connection: Connection | Edge) =>
    connectableSlot(steps, {...connection, sourceHandle: connection.sourceHandle}) !== null;

  const handleConnect = (connection: Connection) => {
    const slot = connectableSlot(steps, connection);
    if (slot) void connect(connection.source, slot, connection.target);
  };

  if (steps.length === 0) {
    return (
      <div className="bg-neutral-50 border-2 border-dashed border-neutral-300 rounded-lg p-12 text-center">
        <Workflow className="h-16 w-16 text-neutral-400 mx-auto mb-4" />
        <p className="text-neutral-600 font-medium">No workflow steps yet</p>
        <p className="text-sm text-neutral-500 mt-2">Add your first step to get started</p>
      </div>
    );
  }

  const canvas = (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      fitView
      // Padding on each side. A plain number would be pixels
      fitViewOptions={{padding: '11.5%', minZoom: 0.5, maxZoom: 1.2}}
      minZoom={0.1}
      maxZoom={2}
      nodesDraggable={false}
      onConnect={handleConnect}
      isValidConnection={isValidConnection}
      connectionLineType={ConnectionLineType.SmoothStep}
      deleteKeyCode={null}
      proOptions={{hideAttribution: true}}
      // The canvas would otherwise follow the device instead of the theme picked in Plunk
      forceColorMode={isDark ? 'dark' : 'light'}
    >
      <Background color="var(--dot-grid)" gap={16} size={1} />
      <Controls showInteractive={false} className="bg-white border border-neutral-200 rounded-lg shadow-md" />
      <MiniMap
        nodeColor={node => {
          const step = steps.find(s => s.id === node.id);
          return step ? STEP_TYPES[step.type].color : 'var(--flow-line)';
        }}
        className="bg-white border border-neutral-200 rounded-lg shadow-md"
        maskColor="var(--flow-minimap-mask)"
      />
      <Panel position="top-left" className="bg-white px-4 py-2.5 rounded-lg shadow-md border border-neutral-200">
        <div className="flex items-center gap-3 text-sm">
          <Workflow className="h-4 w-4 text-neutral-700" />
          <Total count={steps.length} noun="step" />
          <span className="text-neutral-400">·</span>
          <Total count={transitions.length} noun="connection" />
        </div>
      </Panel>
      <Panel position="top-right">
        <button
          ref={expandButton}
          type="button"
          onClick={() => setIsExpanded(e => !e)}
          className="bg-white border border-neutral-200 rounded-lg shadow-md p-2 hover:bg-hover transition-colors"
          title={isExpanded ? 'Exit fullscreen' : 'Expand to fullscreen'}
          aria-label={isExpanded ? 'Exit fullscreen' : 'Expand to fullscreen'}
        >
          {isExpanded ? (
            <Minimize2 className="h-4 w-4 text-neutral-600" />
          ) : (
            <Maximize2 className="h-4 w-4 text-neutral-600" />
          )}
        </button>
      </Panel>
      <Panel position="bottom-center" className="bg-white border border-neutral-200 px-4 py-2.5 rounded-lg shadow-sm">
        <div className="flex items-center gap-2 text-sm text-neutral-600">
          <Lightbulb className="h-4 w-4" />
          <span>
            Click a + to add a step, hover a connection to insert or disconnect, or drag between the dots to connect two
            steps.
          </span>
        </div>
      </Panel>
    </ReactFlow>
  );

  return (
    <>
      {isExpanded ? (
        <Dialog open onOpenChange={setIsExpanded}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            // No zoom on opening: the diagram measures itself then, and would come out at the wrong scale
            className="block h-[90vh] w-[90vw] max-w-none overflow-hidden rounded-xl bg-neutral-50 p-0 shadow-2xl outline-none data-[state=open]:zoom-in-100 sm:rounded-xl"
            // The first control is a step, which would scroll the diagram to it
            onOpenAutoFocus={event => {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
            // The button that opened it was replaced by the one in the page
            onCloseAutoFocus={event => {
              event.preventDefault();
              expandButton.current?.focus();
            }}
          >
            <DialogTitle className="sr-only">Workflow builder</DialogTitle>
            {canvas}
          </DialogContent>
        </Dialog>
      ) : (
        <div className="relative h-[800px] w-full rounded-lg border border-neutral-200 bg-neutral-50 shadow-inner">
          {canvas}
        </div>
      )}

      {dialog?.type === 'add' && (
        <AddStepDialog
          isBetweenSteps={'transitionId' in dialog.at}
          existing={'fromStepId' in dialog.at ? unconnectedSteps(steps, dialog.at.fromStepId) : []}
          onCreate={type => createStep(dialog.at, type)}
          onConnect={async stepId => {
            if ('fromStepId' in dialog.at) await connect(dialog.at.fromStepId, dialog.at.slot, stepId);
          }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.type === 'disconnect' && (
        <DisconnectDialog
          transition={transitions.find(transition => transition.id === dialog.transitionId)}
          steps={steps}
          onConfirm={async () => {
            await change(
              () => network.fetch('DELETE', `/workflows/${workflowId}/transitions/${dialog.transitionId}`),
              'Steps disconnected',
              'Couldn’t disconnect those steps. Try again.',
            );
          }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.type === 'remove' && (
        <RemoveStepDialog
          step={dialog.step}
          steps={steps}
          onConfirm={async ({keepFollowing, deletedCount}) => {
            await change(
              () =>
                network.fetch(
                  'DELETE',
                  `/workflows/${workflowId}/steps/${dialog.step.id}${keepFollowing ? '?splice=true' : ''}`,
                ),
              keepFollowing
                ? 'Step removed from flow'
                : deletedCount > 1
                  ? `Deleted ${deletedCount} steps`
                  : 'Step deleted',
              'Couldn’t delete the step. Try again.',
            );
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function Total({count, noun}: {count: number; noun: string}) {
  return (
    <span className="text-neutral-600">
      <span className="font-semibold text-neutral-900">{count}</span> {noun}
      {count !== 1 && 's'}
    </span>
  );
}

function DisconnectDialog({
  transition,
  steps,
  onConfirm,
  onClose,
}: {
  transition: {fromStepId: string; toStepId: string} | undefined;
  steps: WorkflowStepDetails[];
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  // Gone once the change is in, while the dialog is still closing
  if (!transition) return null;

  const nameOf = (stepId: string) => steps.find(step => step.id === stepId)?.name;
  // These lose their path from the trigger. They stay on the canvas and can be reattached.
  const stranded = reachableSteps(steps, transition.toStepId).length;

  return (
    <ConfirmDialog
      open
      onOpenChange={open => !open && onClose()}
      onConfirm={onConfirm}
      title="Disconnect these steps?"
      description={
        <>
          Removes the connection from <strong>{nameOf(transition.fromStepId)}</strong> to{' '}
          <strong>{nameOf(transition.toStepId)}</strong>. {stranded === 1 ? 'That step' : `Those ${stranded} steps`}{' '}
          will no longer be reachable. Nothing is deleted — reconnect {stranded === 1 ? 'it' : 'them'} from any{' '}
          <strong>+</strong> button.
        </>
      }
      icon={Unlink}
      confirmText="Disconnect"
    />
  );
}
