import {Button} from '@plunk/ui';
import {Handle, type Node, type NodeProps, Position} from '@xyflow/react';
import {
  ExternalLink,
  GitBranch,
  Hourglass,
  Lightbulb,
  Link as LinkIcon,
  type LucideIcon,
  Mail,
  Plus,
  Settings,
  Timer,
  Trash2,
} from 'lucide-react';
import type {ReactNode} from 'react';

import {pluralize} from '../../../lib/format';
import {
  conditionBranches,
  conditionField,
  stepConfig,
  stepSlots,
  type WorkflowStepDetails,
} from '../../../lib/workflowGraph';
import {STEP_TYPES} from '../stepTypes';

import {STEP_WIDTH} from './layout';

export const TARGET_HANDLE_ID = 'in';

const HANDLE_STYLE = {
  background: 'var(--flow-line)',
  width: 10,
  height: 10,
  border: '2px solid var(--color-white)',
  boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
};

export type AddStepNodeType = Node<{label: string; onClick: () => void}, 'addStep'>;

/** The + at the end of every path. */
function AddStepNode({data}: NodeProps<AddStepNodeType>) {
  return (
    <>
      <Handle
        id={TARGET_HANDLE_ID}
        type="target"
        position={Position.Top}
        isConnectable={false}
        style={{...HANDLE_STYLE, width: 14, height: 14}}
      />

      <button
        type="button"
        aria-label={data.label ? `Add step to ${data.label}` : 'Add step'}
        className="block cursor-pointer hover:scale-105 transition-transform"
        onClick={data.onClick}
      >
        <span className="w-16 h-16 rounded-full bg-neutral-100 border-2 border-dashed border-neutral-400 hover:border-neutral-600 hover:bg-white flex items-center justify-center transition-colors">
          <Plus className="h-8 w-8 text-neutral-500" />
        </span>
        {data.label && (
          <span className="block text-xs text-neutral-500 text-center mt-2 font-medium">{data.label}</span>
        )}
      </button>
    </>
  );
}

export type StepNodeType = Node<
  {
    step: WorkflowStepDetails;
    onEdit: () => void;
    /** Left out for the trigger, which can't be removed. */
    onDelete?: () => void;
  },
  'step'
>;

function StepNode({data: {step, onEdit, onDelete}}: NodeProps<StepNodeType>) {
  const {icon: Icon, label, color, background} = STEP_TYPES[step.type];
  const slots = stepSlots(step);

  return (
    <>
      <Handle id={TARGET_HANDLE_ID} type="target" position={Position.Top} style={HANDLE_STYLE} />

      <div
        className="px-5 py-4 rounded-xl border-2 bg-white shadow-sm hover:shadow-md transition-shadow relative group"
        style={{borderColor: color, width: STEP_WIDTH}}
      >
        <div className="absolute -top-3 -right-3 flex gap-1.5 z-10 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Button
            onClick={onEdit}
            variant="outline"
            size="icon"
            className="h-7 w-7"
            title={onDelete ? 'Edit step' : 'Edit trigger settings'}
          >
            <Settings />
          </Button>
          {onDelete && (
            <Button
              onClick={onDelete}
              variant="outline"
              size="icon"
              className="h-7 w-7 hover:bg-red-50 hover:border-red-400"
              title="Delete step"
            >
              <Trash2 />
            </Button>
          )}
        </div>

        <div className="flex items-start gap-3 mb-3">
          <div
            className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center"
            style={{backgroundColor: background}}
          >
            <Icon className="h-5 w-5" style={{color}} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-semibold text-neutral-900 text-sm leading-tight mb-1 break-words">{step.name}</h4>
            <span
              className="inline-flex items-center text-xs px-2 py-0.5 rounded-full font-medium"
              style={{backgroundColor: background, color}}
            >
              {label}
            </span>
          </div>
        </div>

        <StepSummary step={step} />
      </div>

      {slots.map((slot, index) => (
        <Handle
          key={slot.id}
          id={slot.id}
          type="source"
          position={Position.Bottom}
          isConnectable={!slot.isConnected}
          title={slot.isConnected ? undefined : 'Drag to connect to another step'}
          style={{
            ...HANDLE_STYLE,
            background: slot.color,
            left: `${((index + 1) / (slots.length + 1)) * 100}%`,
            cursor: slot.isConnected ? 'default' : 'crosshair',
          }}
        />
      ))}
    </>
  );
}

/** The setting that tells one step of a type from another. */
function StepSummary({step}: {step: WorkflowStepDetails}) {
  const config = stepConfig(step);

  switch (step.type) {
    case 'SEND_EMAIL':
      return (
        step.template && (
          <Summary>
            <a
              href={`/templates/${step.template.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="nodrag flex items-center gap-2 hover:text-blue-600 hover:bg-blue-50 -mx-2 px-2 py-1 rounded transition-colors group/template"
              title="Open template in a new tab"
            >
              <Mail className="h-3 w-3 shrink-0" />
              <span className="truncate flex-1">{step.template.name}</span>
              <ExternalLink className="h-3 w-3 shrink-0 opacity-0 group-hover/template:opacity-100 transition-opacity" />
            </a>
          </Summary>
        )
      );

    case 'DELAY':
      return (
        Boolean(config.amount) && (
          <SummaryLine icon={Timer}>
            Wait {String(config.amount)} {String(config.unit)}
          </SummaryLine>
        )
      );

    case 'CONDITION': {
      const field = conditionField(config);
      const branches = conditionBranches(config);
      return (
        Boolean(field) && (
          <Summary>
            <div className="flex items-center gap-1 mb-1">
              <GitBranch className="h-3 w-3" />
              <span className="font-mono text-[10px] truncate">{field}</span>
            </div>
            <div className="text-[10px] text-neutral-500 ml-4 truncate">
              {branches
                ? `${pluralize(branches.length, 'branch', 'branches')} + default`
                : `${String(config.operator)} "${String(config.value ?? '')}"`}
            </div>
          </Summary>
        )
      );
    }

    case 'WAIT_FOR_EVENT':
    case 'TRIGGER':
      return (
        Boolean(config.eventName) && (
          <SummaryLine icon={step.type === 'TRIGGER' ? Lightbulb : Hourglass}>{String(config.eventName)}</SummaryLine>
        )
      );

    case 'WEBHOOK':
      return (
        Boolean(config.url) && (
          <SummaryLine icon={LinkIcon}>
            {String(config.method ?? 'POST')} {String(config.url)}
          </SummaryLine>
        )
      );

    default:
      return null;
  }
}

function Summary({children}: {children: ReactNode}) {
  return <div className="mt-3 pt-3 border-t border-neutral-100 text-xs text-neutral-600">{children}</div>;
}

function SummaryLine({icon: Icon, children}: {icon: LucideIcon; children: ReactNode}) {
  return (
    <Summary>
      <div className="flex items-center gap-2">
        <Icon className="h-3 w-3 shrink-0" />
        <span className="truncate">{children}</span>
      </div>
    </Summary>
  );
}

export const nodeTypes = {step: StepNode, addStep: AddStepNode};
