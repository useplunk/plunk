import {Button, FormDialogBody, Input, Label} from '@plunk/ui';
import {Variable} from 'lucide-react';
import {useState} from 'react';

import type {ContactField} from '../../lib/hooks/useContacts';
import {SYSTEM_FIELDS} from '../../lib/templateFields';

export function VariableDialog({fields, onInsert}: {fields: ContactField[]; onInsert: (text: string) => void}) {
  const [name, setName] = useState('');
  const [fallback, setFallback] = useState('');

  return (
    <FormDialogBody
      icon={Variable}
      title="Insert variable"
      description="Variables are replaced with each contact's own values when the email is sent."
      canSubmit={Boolean(name)}
      onSubmit={() => onInsert(fallback ? `{{${name} ?? ${fallback}}}` : `{{${name}}}`)}
      submitText="Insert variable"
    >
      <div className="space-y-4">
        <FieldButtons label="Common variables" fields={SYSTEM_FIELDS} onInsert={onInsert} />
        {fields.length > 0 && <FieldButtons label="Contact fields" fields={fields} onInsert={onInsert} />}
        <div className="space-y-2">
          <Label htmlFor="custom-var">Custom variable</Label>
          <Input
            id="custom-var"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Variable name (e.g., firstName)"
          />
          <Input
            aria-label="Default value"
            value={fallback}
            onChange={e => setFallback(e.target.value)}
            placeholder="Default value (optional, e.g., Friend)"
          />
        </div>
      </div>
    </FormDialogBody>
  );
}

function FieldButtons({
  label,
  fields,
  onInsert,
}: {
  label: string;
  fields: ContactField[];
  onInsert: (text: string) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto">
        {fields.map(({field}) => (
          <Button
            key={field}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onInsert(`{{${field}}}`)}
            className="justify-start overflow-hidden"
          >
            <code className="truncate text-xs">{`{{${field}}}`}</code>
          </Button>
        ))}
      </div>
    </div>
  );
}
