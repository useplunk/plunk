import {type DurationUnit, isEmailActivity} from '@plunk/shared';
import {
  Button,
  Input,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectItemWithDescription,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import type {FilterCondition, FilterGroup, SegmentFilter, SegmentFilterOperator} from '@plunk/types';
import {Check, ChevronsUpDown, GripVertical, Plus, Search, Trash2} from 'lucide-react';
import {useCallback, useMemo, useState} from 'react';

import {
  type ConditionFieldType,
  DURATION_UNIT_OPTIONS,
  operatorNeedsUnit,
  operatorNeedsValue,
  operatorsFor,
} from '../../lib/conditionOperators';
import {pluralize} from '../../lib/format';
import {useContactFields} from '../../lib/hooks/useContacts';
import {useEventNames} from '../../lib/hooks/useEventNames';
import {useSegments} from '../../lib/hooks/useSegments';
import {NEW_FILTER} from '../../lib/segmentForm';

const STANDARD_FIELDS = [
  {value: 'email', label: 'Email', type: 'string', category: 'Contact fields'},
  {value: 'subscribed', label: 'Subscribed', type: 'boolean', category: 'Contact fields'},
  {value: 'createdAt', label: 'Created at', type: 'date', category: 'Contact fields'},
  {value: 'updatedAt', label: 'Updated at', type: 'date', category: 'Contact fields'},
] as const;

interface FieldOption {
  value: string;
  label: string;
  description?: string;
  type: ConditionFieldType;
  category: 'Contact fields' | 'Custom data' | 'Events' | 'Email activity' | 'Segments';
}

// Hook to fetch available fields, events, and segments. Through SWR so reopening the
// builder reuses what an earlier mount loaded.
function useAvailableOptions(currentSegmentId?: string) {
  const {fieldDetails, isLoading: fieldsLoading} = useContactFields();
  const {eventNames, isLoading: eventsLoading} = useEventNames();
  const {data: segments, isLoading: segmentsLoading} = useSegments();

  const fields = useMemo<FieldOption[]>(() => {
    // Build field options from typed fields, falling back to the standard ones if the request failed
    const typedFields: FieldOption[] =
      fieldDetails.length > 0
        ? fieldDetails.map(f => {
            const isCustomData = f.field.startsWith('data.');
            return {
              value: f.field,
              label: isCustomData ? f.field.replace('data.', '') : f.field,
              type: f.type,
              category: isCustomData ? ('Custom data' as const) : ('Contact fields' as const),
            };
          })
        : [...STANDARD_FIELDS];

    const eventOptions: FieldOption[] = [];
    const emailOptions: FieldOption[] = [];

    eventNames.forEach(name => {
      if (name.startsWith('email.')) {
        if (!isEmailActivity(name.slice('email.'.length))) return;
        emailOptions.push({
          value: name,
          label: name
            .replace('email.', '')
            .replace(/([A-Z])/g, ' $1')
            .trim(),
          type: 'event' as const,
          category: 'Email activity' as const,
        });
      } else {
        // Ensure event has the 'event.' prefix for backend compatibility
        const eventValue = name.startsWith('event.') ? name : `event.${name}`;
        eventOptions.push({
          value: eventValue,
          label: name.replace(/^event\./, ''),
          type: 'event' as const,
          category: 'Events' as const,
        });
      }
    });

    // Build segment options, excluding the current segment to prevent self-reference
    const segmentOptions: FieldOption[] = (segments ?? [])
      .filter(s => s.id !== currentSegmentId)
      .map(s => ({
        value: `segment.${s.id}`,
        label: s.name,
        description: pluralize(s.memberCount, 'person', 'people'),
        type: 'segment' as const,
        category: 'Segments' as const,
      }));

    return [...typedFields, ...eventOptions, ...emailOptions, ...segmentOptions];
  }, [fieldDetails, eventNames, segments, currentSegmentId]);

  return {fields, loading: fieldsLoading || eventsLoading || segmentsLoading};
}

const defaultValue = (type: ConditionFieldType) => ({boolean: true, number: 0})[type as string] ?? '';

/** The filter with another operator, and a value that operator can use. */
function withOperator(filter: SegmentFilter, operator: SegmentFilterOperator, type: ConditionFieldType): SegmentFilter {
  const {field, value, unit} = filter;
  if (!operatorNeedsValue(operator)) return {field, operator};
  if (operatorNeedsUnit(operator)) {
    return {field, operator, value: typeof value === 'number' && value > 0 ? value : 7, unit: unit ?? 'days'};
  }
  const keepsValue = operatorNeedsValue(filter.operator) && !operatorNeedsUnit(filter.operator);
  return {field, operator, value: keepsValue ? value : defaultValue(type)};
}

/** The filter on another field. Fields of the same type keep the operator and value. */
function withField(filter: SegmentFilter, from: ConditionFieldType, to: FieldOption): SegmentFilter {
  if (from === to.type) return {...filter, field: to.value};
  const operators = operatorsFor(to.type).map(option => option.value);
  const operator = operators.includes(filter.operator) ? filter.operator : operators[0]!;
  return withOperator({field: to.value, operator, value: defaultValue(to.type)}, operator, to.type);
}

interface FilterRowProps {
  filter: SegmentFilter;
  onChange: (filter: SegmentFilter) => void;
  onRemove: () => void;
  availableFields: FieldOption[];
}

function FilterRow({filter, onChange, onRemove, availableFields}: FilterRowProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selectedField = availableFields.find(f => f.value === filter.field);
  const fieldType = selectedField?.type ?? 'string';

  const handleFieldChange = (field: FieldOption) => {
    onChange(withField(filter, fieldType, field));
    setOpen(false);
    setSearch('');
  };

  // Group fields by category for display (memoized to avoid expensive reduce on every render)
  const groupedFields = useMemo(() => {
    return availableFields.reduce<Record<string, FieldOption[]>>((acc, field) => {
      if (!acc[field.category]) {
        acc[field.category] = [];
      }
      acc[field.category]!.push(field);
      return acc;
    }, {});
  }, [availableFields]);

  // Filter fields based on search (memoized to avoid expensive filter on every keystroke)
  const filteredGroups = useMemo(() => {
    return Object.entries(groupedFields).reduce(
      (acc, [category, fields]) => {
        const filtered = fields.filter(
          f =>
            f.label.toLowerCase().includes(search.toLowerCase()) ||
            f.value.toLowerCase().includes(search.toLowerCase()),
        );
        if (filtered.length > 0) {
          acc[category] = filtered;
        }
        return acc;
      },
      {} as Record<string, FieldOption[]>,
    );
  }, [groupedFields, search]);

  return (
    <div className="flex items-start gap-2 p-3 bg-neutral-50 rounded-lg border border-neutral-200">
      <div className="flex-1 grid grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-neutral-600">Field</Label>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                role="combobox"
                aria-expanded={open}
                className="w-full justify-between text-sm font-normal"
              >
                <span className="truncate">{selectedField?.label ?? filter.field}</span>
                <ChevronsUpDown className="opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[350px] p-0" align="start">
              <div className="flex items-center border-b px-3 py-2">
                <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                <Input
                  placeholder="Search fields, events, or email activity…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="border-0 p-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                />
              </div>
              <div className="max-h-[300px] overflow-y-auto p-1">
                {Object.keys(filteredGroups).length === 0 ? (
                  <div className="py-6 text-center text-sm text-neutral-500">No fields or events found.</div>
                ) : (
                  Object.entries(filteredGroups).map(([category, fields]) => (
                    <div key={category} className="py-1">
                      <div className="px-2 py-1.5 text-xs font-semibold text-neutral-500">{category}</div>
                      {fields.map(field => (
                        <button
                          key={field.value}
                          onClick={() => handleFieldChange(field)}
                          className="w-full flex items-center rounded-sm px-2 py-1.5 text-sm hover:bg-neutral-100 cursor-pointer text-left"
                        >
                          <Check
                            className={`mr-2 h-4 w-4 ${filter.field === field.value ? 'opacity-100' : 'opacity-0'}`}
                          />
                          <div className="flex flex-col flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-neutral-900">{field.label}</span>
                              <span className="text-xs px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 font-mono">
                                {field.type}
                              </span>
                            </div>
                            {field.description ? (
                              <span className="text-xs text-neutral-500">{field.description}</span>
                            ) : field.value !== field.label ? (
                              <span className="text-xs text-neutral-500">{field.value}</span>
                            ) : null}
                          </div>
                        </button>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-neutral-600">Operator</Label>
          <Select
            value={filter.operator}
            onValueChange={(operator: SegmentFilterOperator) => onChange(withOperator(filter, operator, fieldType))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {operatorsFor(fieldType).map(op => (
                <SelectItemWithDescription
                  key={op.value}
                  value={op.value}
                  title={op.label}
                  description={op.description}
                />
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-neutral-600">Value</Label>
          {!operatorNeedsValue(filter.operator) ? (
            <div className="h-9 flex items-center text-sm text-neutral-400 px-3 bg-neutral-100 rounded border border-neutral-200">
              No value needed
            </div>
          ) : operatorNeedsUnit(filter.operator) ? (
            <div className="flex gap-1">
              <Input
                type="number"
                value={filter.value as number}
                onChange={e => onChange({...filter, value: parseInt(e.target.value) || 0})}
                className="text-sm flex-1 bg-white"
                min="1"
              />
              <Select value={filter.unit || 'days'} onValueChange={(v: DurationUnit) => onChange({...filter, unit: v})}>
                <SelectTrigger className="w-[110px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DURATION_UNIT_OPTIONS.map(unit => (
                    <SelectItem key={unit.value} value={unit.value}>
                      {unit.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : fieldType === 'boolean' ? (
            <Select
              value={String(filter.value ?? 'true')}
              onValueChange={v => onChange({...filter, value: v === 'true'})}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="true">True</SelectItem>
                <SelectItem value="false">False</SelectItem>
              </SelectContent>
            </Select>
          ) : fieldType === 'number' ? (
            <Input
              type="number"
              value={typeof filter.value === 'number' ? filter.value : ''}
              onChange={e => {
                const val = e.target.value;
                onChange({...filter, value: val === '' ? 0 : parseFloat(val) || 0});
              }}
              className="text-sm bg-white"
              placeholder="e.g., 30"
            />
          ) : fieldType === 'date' ? (
            <Input
              type="date"
              value={filter.value ? String(filter.value).split('T')[0] : ''}
              onChange={e => onChange({...filter, value: e.target.value})}
              className="text-sm bg-white"
            />
          ) : (
            <Input
              type="text"
              value={String(filter.value ?? '')}
              onChange={e => onChange({...filter, value: e.target.value})}
              className="text-sm bg-white"
              placeholder="e.g., pro"
            />
          )}
        </div>
      </div>

      <Button
        type="button"
        variant="destructiveGhost"
        size="sm"
        onClick={onRemove}
        className="mt-6"
        aria-label="Remove filter"
      >
        <Trash2 />
      </Button>
    </div>
  );
}

interface FilterGroupComponentProps {
  group: FilterGroup;
  onChange: (group: FilterGroup) => void;
  onRemove?: () => void;
  depth?: number;
  availableFields: FieldOption[];
}

function FilterGroupComponent({group, onChange, onRemove, depth = 0, availableFields}: FilterGroupComponentProps) {
  const addFilter = useCallback(() => {
    onChange({
      ...group,
      filters: [...group.filters, NEW_FILTER],
    });
  }, [group, onChange]);

  const updateFilter = useCallback(
    (index: number, filter: SegmentFilter) => {
      onChange({
        ...group,
        filters: group.filters.map((f, i) => (i === index ? filter : f)),
      });
    },
    [group, onChange],
  );

  const removeFilter = useCallback(
    (index: number) => {
      onChange({
        ...group,
        filters: group.filters.filter((_, i) => i !== index),
      });
    },
    [group, onChange],
  );

  const addNestedCondition = useCallback(() => {
    onChange({
      ...group,
      conditions: {
        logic: 'AND',
        groups: [{filters: [NEW_FILTER]}],
      },
    });
  }, [group, onChange]);

  const updateNestedCondition = useCallback(
    (condition: FilterCondition) => {
      onChange({
        ...group,
        conditions: condition,
      });
    },
    [group, onChange],
  );

  const removeNestedCondition = useCallback(() => {
    const rest = {...group};
    delete rest.conditions;
    onChange(rest);
  }, [group, onChange]);

  const bgColors = ['bg-white', 'bg-neutral-50', 'bg-white', 'bg-neutral-50'];
  const borderColors = ['border-neutral-200', 'border-neutral-200', 'border-neutral-300', 'border-neutral-300'];

  return (
    <div
      className={`p-4 rounded-lg border ${borderColors[depth % borderColors.length]} ${bgColors[depth % bgColors.length]}`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <GripVertical className="h-4 w-4 text-neutral-400" />
          <span className="text-sm font-medium text-neutral-700">Filter group {depth > 0 && `(Nested)`}</span>
        </div>
        {onRemove && (
          <Button type="button" variant="destructiveGhost" size="sm" onClick={onRemove} aria-label="Remove group">
            <Trash2 />
          </Button>
        )}
      </div>

      <div className="space-y-3">
        {group.filters.map((filter, index) => (
          <FilterRow
            key={`${filter.field}-${filter.operator}-${index}`}
            filter={filter}
            onChange={f => updateFilter(index, f)}
            onRemove={() => removeFilter(index)}
            availableFields={availableFields}
          />
        ))}

        {group.conditions && (
          <div className="mt-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-medium text-neutral-600 uppercase tracking-wide">Nested conditions</span>
              <Button
                type="button"
                variant="destructiveGhost"
                size="sm"
                onClick={removeNestedCondition}
                className="h-6 text-xs"
              >
                Remove nested
              </Button>
            </div>
            <FilterConditionComponent
              condition={group.conditions}
              onChange={updateNestedCondition}
              depth={depth + 1}
              availableFields={availableFields}
            />
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={addFilter} className="flex-1">
            <Plus />
            Add filter
          </Button>
          {!group.conditions && (
            <Button type="button" variant="outline" size="sm" onClick={addNestedCondition} className="flex-1">
              <Plus />
              Add nested condition
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

interface FilterConditionComponentProps {
  condition: FilterCondition;
  onChange: (condition: FilterCondition) => void;
  depth?: number;
  availableFields: FieldOption[];
}

function FilterConditionComponent({condition, onChange, depth = 0, availableFields}: FilterConditionComponentProps) {
  const addGroup = useCallback(() => {
    onChange({
      ...condition,
      groups: [...condition.groups, {filters: [NEW_FILTER]}],
    });
  }, [condition, onChange]);

  const updateGroup = useCallback(
    (index: number, group: FilterGroup) => {
      onChange({
        ...condition,
        groups: condition.groups.map((g, i) => (i === index ? group : g)),
      });
    },
    [condition, onChange],
  );

  const removeGroup = useCallback(
    (index: number) => {
      onChange({
        ...condition,
        groups: condition.groups.filter((_, i) => i !== index),
      });
    },
    [condition, onChange],
  );

  const toggleLogic = useCallback(() => {
    onChange({
      ...condition,
      logic: condition.logic === 'AND' ? 'OR' : 'AND',
    });
  }, [condition, onChange]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-neutral-600">Groups are combined with:</span>
          <Button
            type="button"
            variant={condition.logic === 'AND' ? 'default' : 'outline'}
            size="sm"
            onClick={toggleLogic}
            className="font-mono font-bold"
          >
            {condition.logic}
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        {condition.groups.map((group, index) => (
          <div key={`group-${depth}-${index}-${group.filters.length}`}>
            {index > 0 && (
              <div className="flex items-center justify-center my-2">
                <div className="px-3 py-1 bg-neutral-900 text-white text-xs font-bold font-mono rounded-full">
                  {condition.logic}
                </div>
              </div>
            )}
            <FilterGroupComponent
              group={group}
              onChange={g => updateGroup(index, g)}
              onRemove={condition.groups.length > 1 ? () => removeGroup(index) : undefined}
              depth={depth}
              availableFields={availableFields}
            />
          </div>
        ))}
      </div>

      <Button type="button" variant="outline" onClick={addGroup} className="w-full">
        <Plus />
        Add group
      </Button>
    </div>
  );
}

interface SegmentFilterBuilderProps {
  condition: FilterCondition;
  onChange: (condition: FilterCondition) => void;
  currentSegmentId?: string;
}

export function SegmentFilterBuilder({condition, onChange, currentSegmentId}: SegmentFilterBuilderProps) {
  const {fields, loading} = useAvailableOptions(currentSegmentId);

  if (loading) {
    return <div className="text-sm text-neutral-500 py-4">Loading available fields and events...</div>;
  }

  return <FilterConditionComponent condition={condition} onChange={onChange} availableFields={fields} />;
}
