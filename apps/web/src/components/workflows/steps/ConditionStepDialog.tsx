import {MAX_CONDITION_BRANCHES, VALUELESS_OPERATORS, WORKFLOW_CONDITION_OPERATORS} from '@plunk/shared';
import type {ContactFieldType, WorkflowField} from '@plunk/types';
import type {ConditionOperator} from '@plunk/shared';
import {
  Button,
  IconSpinner,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import {AlertTriangle, Info, Plus, Trash2} from 'lucide-react';
import {type ReactNode, useState} from 'react';

import {type OperatorOption, operatorsFor} from '../../../lib/conditionOperators';
import {parseCustomValue} from '../../../lib/customData';
import {fieldsByCategory, useWorkflowFields} from '../../../lib/hooks/useWorkflowFields';
import {conditionBranches, conditionField, stepConfig, transitionBranch} from '../../../lib/workflowGraph';

import {StepDialog, type StepDialogProps} from './StepDialog';

type ConditionMode = 'binary' | 'multi';

/** A comparison being edited. The value stays text until it is saved. */
interface Rule {
  operator: ConditionOperator;
  value: string;
}

interface Branch extends Rule {
  id: string;
  name: string;
}

const MODES: {value: ConditionMode; label: string; description: string}[] = [
  {value: 'binary', label: 'Simple (If/Else)', description: 'Evaluates a single condition with Yes/No paths'},
  {
    value: 'multi',
    label: 'Multi-branch (Switch)',
    description: 'Match a field against multiple values, each routing to its own branch',
  },
];

const newRule = (type: ContactFieldType): Rule => ({operator: 'equals', value: type === 'boolean' ? 'true' : ''});
const newBranch = (type: ContactFieldType): Branch => ({
  // Only has to be unique within the step
  id: Math.random().toString(36).slice(2, 10),
  name: '',
  ...newRule(type),
});

const ruleOf = (saved: {operator?: unknown; value?: unknown}): Rule => ({
  operator: (saved.operator ?? 'equals') as ConditionOperator,
  value: String(saved.value ?? ''),
});

/**
 * A condition compares by type: 5 doesn't equal "5". So the value is stored as the field's type,
 * and read from what was typed for event data, whose type isn't known. A value left as it was keeps
 * its stored form: re-typing it, before the field types have even loaded, would count as a change,
 * which the API refuses while contacts are in the workflow.
 */
const ruleValue = (rule: Rule, field: WorkflowField | undefined, saved: {value?: unknown} | undefined) => ({
  operator: rule.operator,
  value:
    saved?.value !== undefined && String(saved.value) === rule.value
      ? // Stored by this dialog, so one of the values parseCustomValue gives.
        (saved.value as ReturnType<typeof parseCustomValue>)
      : field?.type === 'string' && !field.field.startsWith('event.')
        ? rule.value
        : parseCustomValue(rule.value),
});

export function ConditionStepDialog(props: StepDialogProps) {
  const {step, workflow} = props;
  const saved = stepConfig(step);
  const savedBranches = conditionBranches(saved);
  const savedMode: ConditionMode = savedBranches ? 'multi' : 'binary';

  const [mode, setMode] = useState(savedMode);
  const [fieldName, setFieldName] = useState(conditionField(saved));
  const [rule, setRule] = useState(() => ruleOf(saved));
  const [branches, setBranches] = useState<Branch[]>(
    () => savedBranches?.map(branch => ({...branch, ...ruleOf(branch)})) ?? [newBranch('string')],
  );

  const trigger = workflow.triggerConfig as {eventName?: string} | null;
  const {fields, isLoading} = useWorkflowFields(trigger?.eventName);

  const field = fields.find(candidate => candidate.field === fieldName);
  const fieldType = field?.type ?? 'string';
  const operators = operatorsFor(fieldType, WORKFLOW_CONDITION_OPERATORS);

  const changeField = (nextName: string) => {
    const nextType = fields.find(candidate => candidate.field === nextName)?.type ?? 'string';
    const supported = operatorsFor(nextType, WORKFLOW_CONDITION_OPERATORS).map(operator => operator.value);
    const adapt = <R extends Rule>(current: R): R => ({
      ...current,
      ...(!supported.includes(current.operator) && {operator: 'equals'}),
      ...((nextType === 'boolean') !== (fieldType === 'boolean') && {value: newRule(nextType).value}),
    });
    setFieldName(nextName);
    setRule(adapt);
    setBranches(current => current.map(adapt));
  };

  const namedBranches = branches.filter(branch => branch.name.trim());
  const unchangedField = fieldName === conditionField(saved);
  const isConnected = step.outgoingTransitions.some(transition => transitionBranch(transition) !== null);

  return (
    <StepDialog
      {...props}
      config={
        mode === 'multi'
          ? {
              mode,
              field: fieldName,
              branches: namedBranches.map(branch => ({
                id: branch.id,
                name: branch.name.trim(),
                ...ruleValue(
                  branch,
                  field,
                  unchangedField ? savedBranches?.find(({id}) => id === branch.id) : undefined,
                ),
              })),
            }
          : {field: fieldName, ...ruleValue(rule, field, unchangedField ? saved : undefined)}
      }
      problem={
        !fieldName
          ? 'Select a field'
          : mode === 'multi' && namedBranches.length === 0 && 'At least one branch with a name is required'
      }
    >
      <div className="space-y-4">
        <div>
          <Label className="mb-2 block">Condition mode</Label>
          <div className="flex gap-2" role="radiogroup" aria-label="Condition mode">
            {MODES.map(option => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={mode === option.value}
                onClick={() => setMode(option.value)}
                // The branches of the two modes don't match, so switching would strand the connections
                disabled={isConnected && option.value !== savedMode}
                className={`flex-1 px-3 py-2 rounded-lg border-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  mode === option.value
                    ? 'border-neutral-900 bg-neutral-900 text-white'
                    : 'border-neutral-200 text-neutral-700 enabled:hover:border-neutral-400 enabled:hover:bg-neutral-50'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-neutral-500 mt-1.5">{MODES.find(option => option.value === mode)!.description}</p>
          {isConnected && (
            <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              <AlertTriangle className="h-3 w-3 inline mr-1" />
              The mode can&apos;t change while branches are connected. Disconnect all branch connections first.
            </div>
          )}
        </div>

        <FieldPicker value={fieldName} onChange={changeField} fields={fields} isLoading={isLoading} />

        {mode === 'binary' ? (
          <RuleFields id="editCondition" rule={rule} onChange={setRule} operators={operators} fieldType={fieldType} />
        ) : (
          <BranchesEditor branches={branches} onChange={setBranches} operators={operators} fieldType={fieldType} />
        )}
      </div>
    </StepDialog>
  );
}

const REQUIRED = <span className="text-red-500"> *</span>;

function FieldPicker({
  value,
  onChange,
  fields,
  isLoading,
}: {
  value: string;
  onChange: (field: string) => void;
  fields: WorkflowField[];
  isLoading: boolean;
}) {
  let control: ReactNode;
  if (isLoading) {
    control = (
      <div className="flex items-center gap-2 px-3 py-2 border border-neutral-200 rounded-lg text-sm text-neutral-500 mt-1.5">
        <IconSpinner size="sm" />
        Loading fields…
      </div>
    );
  } else if (fields.length === 0) {
    control = (
      <Input
        id="editConditionField"
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        required
        placeholder="e.g., contact.subscribed or contact.data.plan"
        className="mt-1.5"
      />
    );
  } else {
    control = (
      <Select value={value} onValueChange={onChange} required>
        <SelectTrigger id="editConditionField" className="mt-1.5">
          <SelectValue placeholder="Select a field…" />
        </SelectTrigger>
        <SelectContent>
          {fieldsByCategory(fields).map(([category, categoryFields]) => (
            <div key={category}>
              <div className="px-2 py-1.5 text-xs font-semibold text-neutral-500">{category}</div>
              {categoryFields.map(({field, type}) => (
                <SelectItem key={field} value={field}>
                  <div className="flex items-center gap-2">
                    <span>{field.replace('contact.', '').replace('data.', '')}</span>
                    <span className="text-xs px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-600 font-mono">
                      {type}
                    </span>
                  </div>
                </SelectItem>
              ))}
            </div>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <div>
      <Label htmlFor="editConditionField">Field to check{REQUIRED}</Label>
      {control}
    </div>
  );
}

/** The operator and, when it takes one, the value to compare with. */
function RuleFields<R extends Rule>({
  id,
  rule,
  onChange,
  operators,
  fieldType,
}: {
  id: string;
  rule: R;
  onChange: (rule: R) => void;
  operators: OperatorOption[];
  fieldType: ContactFieldType;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <div>
        <Label htmlFor={`${id}Operator`}>Operator</Label>
        <Select
          value={rule.operator}
          onValueChange={(operator: ConditionOperator) => onChange({...rule, operator})}
        >
          <SelectTrigger id={`${id}Operator`} className="mt-1.5">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {operators.map(operator => (
              <SelectItem key={operator.value} value={operator.value}>
                {operator.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!VALUELESS_OPERATORS.includes(rule.operator) && (
        <div>
          <Label htmlFor={`${id}Value`}>Value</Label>
          {fieldType === 'boolean' ? (
            <Select value={rule.value} onValueChange={value => onChange({...rule, value})}>
              <SelectTrigger id={`${id}Value`} className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="true">True</SelectItem>
                <SelectItem value="false">False</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <Input
              id={`${id}Value`}
              type={{number: 'number', date: 'datetime-local', string: 'text'}[fieldType]}
              value={rule.value}
              onChange={e => onChange({...rule, value: e.target.value})}
              required
              placeholder={{number: 'e.g., 100', date: '', string: 'e.g., premium'}[fieldType]}
              className="mt-1.5"
            />
          )}
        </div>
      )}
    </div>
  );
}

function BranchesEditor({
  branches,
  onChange,
  operators,
  fieldType,
}: {
  branches: Branch[];
  onChange: (branches: Branch[]) => void;
  operators: OperatorOption[];
  fieldType: ContactFieldType;
}) {
  const update = (next: Branch) => onChange(branches.map(branch => (branch.id === next.id ? next : branch)));

  return (
    <div className="space-y-3">
      <Label>Branches</Label>

      {branches.map((branch, index) => (
        <div key={branch.id} className="p-3 border border-neutral-200 rounded-lg space-y-3 bg-neutral-50/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500">Branch {index + 1}</span>
            {branches.length > 1 && (
              <Button
                type="button"
                variant="destructiveGhost"
                size="icon"
                className="h-7 w-7"
                aria-label={`Remove branch ${index + 1}`}
                onClick={() => onChange(branches.filter(other => other.id !== branch.id))}
              >
                <Trash2 />
              </Button>
            )}
          </div>

          <div>
            <Label htmlFor={`${branch.id}Name`}>Name{REQUIRED}</Label>
            <Input
              id={`${branch.id}Name`}
              type="text"
              value={branch.name}
              onChange={e => update({...branch, name: e.target.value})}
              placeholder="e.g., Premium, Free, Enterprise"
              className="mt-1.5"
            />
          </div>

          <RuleFields id={branch.id} rule={branch} onChange={update} operators={operators} fieldType={fieldType} />
        </div>
      ))}

      {branches.length < MAX_CONDITION_BRANCHES && (
        <button
          type="button"
          onClick={() => onChange([...branches, newBranch(fieldType)])}
          className="flex items-center gap-1.5 text-sm text-neutral-700 hover:text-neutral-900 font-medium"
        >
          <Plus className="h-3.5 w-3.5" />
          Add branch
        </button>
      )}

      <div className="p-2 bg-neutral-100 rounded-lg text-xs text-neutral-600 flex items-start gap-2">
        <Info className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
        <span>
          Branches are evaluated in order. The first match wins. Contacts not matching any branch will follow the{' '}
          <strong>Default</strong> path.
        </span>
      </div>
    </div>
  );
}
