import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import {ChevronDown, Plus, Trash2} from 'lucide-react';
import Link from 'next/link';
import {useState} from 'react';

import {WIKI_URI} from '../../../lib/constants';
import {stepConfig} from '../../../lib/workflowGraph';

import {StepDialog, type StepDialogProps} from './StepDialog';

interface HeaderEntry {
  key: string;
  value: string;
}

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

export function WebhookStepDialog(props: StepDialogProps) {
  const saved = stepConfig(props.step);
  const [url, setUrl] = useState(String(saved.url ?? ''));
  const [method, setMethod] = useState(String(saved.method ?? 'POST'));
  const [headers, setHeaders] = useState<HeaderEntry[]>(() =>
    Object.entries(saved.headers ?? {}).map(([key, value]) => ({key, value: String(value)})),
  );
  const [showPayload, setShowPayload] = useState(false);

  const updateHeader = (index: number, patch: Partial<HeaderEntry>) => {
    setHeaders(prev => prev.map((h, i) => (i === index ? {...h, ...patch} : h)));
  };

  return (
    <StepDialog
      {...props}
      config={{
        // Keeps a body set through the API, which has no field here
        ...(props.step.config as object),
        url,
        method,
        headers: Object.fromEntries(
          headers.map(({key, value}) => [key.trim(), value.trim()]).filter(([key, value]) => key && value),
        ),
      }}
    >
      <div className="space-y-4">
        <Collapsible open={showPayload} onOpenChange={setShowPayload}>
          <div className="flex items-center justify-between">
            <CollapsibleTrigger className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-700">
              <ChevronDown className={`h-3 w-3 transition-transform ${showPayload ? 'rotate-180' : ''}`} />
              {showPayload ? 'Hide' : 'View'} request payload
            </CollapsibleTrigger>
            <Link
              href={`${WIKI_URI}/webhook-events#webhook-payload`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-neutral-500 hover:text-neutral-700 underline underline-offset-2"
            >
              Webhook guide
            </Link>
          </div>
          <CollapsibleContent className="mt-2">
            <pre className="text-[10px] bg-neutral-50 p-2 rounded border border-neutral-200 overflow-x-auto">
              {`{
  "contact": { "email": "user@example.com", "subscribed": true, "data": { ... } },
  "workflow": { "id": "wf_...", "name": "Welcome Series" },
  "execution": { "id": "exec_...", "startedAt": "2025-01-19T..." },
  "event": { ... }
}`}
            </pre>
          </CollapsibleContent>
        </Collapsible>

        <div>
          <Label htmlFor="editWebhookUrl">URL</Label>
          <Input
            className="font-mono mt-1.5"
            id="editWebhookUrl"
            type="url"
            value={url}
            onChange={e => setUrl(e.target.value)}
            required
            placeholder="https://api.example.com/webhook"
          />
        </div>

        <div>
          <Label htmlFor="editWebhookMethod">Method</Label>
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger id="editWebhookMethod" className="font-mono mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METHODS.map(option => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <Label>Headers</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setHeaders(prev => [...prev, {key: '', value: ''}])}
              className="h-7 text-xs"
            >
              <Plus />
              Add
            </Button>
          </div>

          <div className="space-y-2">
            {headers.map((header, index) => (
              <div key={index} className="flex gap-2 items-center">
                <Input
                  placeholder="e.g., plan"
                  value={header.key}
                  onChange={e => updateHeader(index, {key: e.target.value})}
                  className="text-sm font-mono"
                />
                <Input
                  placeholder="e.g., pro"
                  value={header.value}
                  onChange={e => updateHeader(index, {value: e.target.value})}
                  className="text-sm font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setHeaders(prev => prev.filter((_, i) => i !== index))}
                  className="h-9 w-9 p-0 flex-shrink-0"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </StepDialog>
  );
}
