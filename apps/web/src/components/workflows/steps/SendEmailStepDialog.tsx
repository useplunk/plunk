import {Input, Label, Select, SelectContent, SelectItemWithDescription, SelectTrigger, SelectValue} from '@plunk/ui';
import {ExternalLink} from 'lucide-react';
import {useState} from 'react';

import {stepConfig} from '../../../lib/workflowGraph';
import {TemplateSearchPicker} from '../../TemplateSearchPicker';

import {StepDialog, type StepDialogProps} from './StepDialog';

export function SendEmailStepDialog(props: StepDialogProps) {
  const recipient = stepConfig(props.step).recipient as {type?: string; customEmail?: string} | undefined;

  const [templateId, setTemplateId] = useState(props.step.templateId ?? '');
  const [recipientType, setRecipientType] = useState<'CONTACT' | 'CUSTOM'>(
    recipient?.type === 'CUSTOM' ? 'CUSTOM' : 'CONTACT',
  );
  const [customEmail, setCustomEmail] = useState(recipient?.customEmail ?? '');

  return (
    <StepDialog
      {...props}
      templateId={templateId}
      config={{
        templateId,
        recipient: {
          type: recipientType,
          ...(recipientType === 'CUSTOM' && {customEmail: customEmail.trim()}),
        },
      }}
      problem={!templateId && 'Select a template'}
    >
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="editTemplate">Email template</Label>
            {templateId && (
              <a
                href={`/templates/${templateId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-blue-600 transition-colors"
              >
                Edit template
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <div className="mt-1.5">
            <TemplateSearchPicker
              id="editTemplate"
              value={templateId}
              initialName={props.step.template?.name}
              onChange={setTemplateId}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="editRecipientType">Send to</Label>
          <Select value={recipientType} onValueChange={value => setRecipientType(value as 'CONTACT' | 'CUSTOM')}>
            <SelectTrigger id="editRecipientType" className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItemWithDescription
                value="CONTACT"
                title="Contact"
                description="Send to the contact that triggered the workflow"
              />
              <SelectItemWithDescription
                value="CUSTOM"
                title="Custom email"
                description="Send to a specific email address"
              />
            </SelectContent>
          </Select>
        </div>

        {recipientType === 'CUSTOM' && (
          <div>
            <Label htmlFor="editCustomEmail">Email address</Label>
            <Input
              id="editCustomEmail"
              type="email"
              value={customEmail}
              onChange={e => setCustomEmail(e.target.value)}
              required
              placeholder="e.g., admin@example.com"
              className="mt-1.5"
            />
          </div>
        )}
      </div>
    </StepDialog>
  );
}
