import type {Json} from '@plunk/shared';
import {Button, Input, Label} from '@plunk/ui';
import {Plus, Trash2} from 'lucide-react';
import {useState} from 'react';

import {type CustomData, parseCustomValue} from '../lib/customData';

interface Pair {
  key: string;
  /** What is in the field. The stored value is read from it only once it is edited. */
  text: string;
  value: Json;
}

const asText = (value: Json) => (typeof value === 'string' ? value : JSON.stringify(value));

/** Custom data fields, one row per key. Rows without a name are left out of what it reports. */
export function KeyValueEditor({
  initialData,
  onChange,
}: {
  initialData?: CustomData;
  onChange: (data: CustomData) => void;
}) {
  const [pairs, setPairs] = useState<Pair[]>(() =>
    Object.entries(initialData ?? {}).map(([key, value]) => ({key, text: asText(value), value})),
  );

  const update = (next: Pair[]) => {
    setPairs(next);
    onChange(Object.fromEntries(next.filter(pair => pair.key.trim() !== '').map(pair => [pair.key, pair.value])));
  };

  const updatePair = (index: number, patch: Partial<Pair>) =>
    update(pairs.map((pair, i) => (i === index ? {...pair, ...patch} : pair)));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label>Custom data</Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => update([...pairs, {key: '', text: '', value: ''}])}
        >
          <Plus />
          Add field
        </Button>
      </div>

      {pairs.length === 0 ? (
        <div className="text-center py-8 border border-dashed border-neutral-200 rounded-lg bg-neutral-50">
          <p className="text-sm text-neutral-500">No custom fields yet</p>
          <p className="text-xs text-neutral-400 mt-1">Click &quot;Add field&quot; to create custom data fields</p>
        </div>
      ) : (
        <div className="space-y-2">
          {pairs.map((pair, index) => (
            <div key={index} className="flex gap-2 items-start">
              <Input
                type="text"
                aria-label="Field name"
                placeholder="e.g., plan"
                value={pair.key}
                onChange={e => updatePair(index, {key: e.target.value})}
                className="flex-1 text-sm"
              />
              <Input
                type="text"
                aria-label="Value"
                placeholder="e.g., pro"
                value={pair.text}
                onChange={e => updatePair(index, {text: e.target.value, value: parseCustomValue(e.target.value)})}
                className="flex-1 text-sm"
              />
              <Button
                type="button"
                variant="destructiveGhost"
                size="icon"
                aria-label="Remove field"
                onClick={() => update(pairs.filter((_, i) => i !== index))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
