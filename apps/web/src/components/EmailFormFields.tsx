import {detectUnsubscribeSignal} from '@plunk/shared';
import {Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label} from '@plunk/ui';
import {TriangleAlert} from 'lucide-react';

import {useActiveProject} from '../lib/contexts/ActiveProjectProvider';
import type {EmailForm} from '../lib/emailForm';

import {EmailDomainInput} from './EmailDomainInput';
import {EmailEditor} from './EmailEditor';
import {EMAIL_TYPES} from './EmailTypeBadge';
import {TrackingOverrideSelect} from './TrackingOverrideSelect';

const PLACEHOLDERS = {
  template: {
    name: 'e.g., Welcome email',
    description: 'e.g., Sent to new subscribers',
    subject: 'e.g., Welcome to Acme',
  },
  campaign: {
    name: 'e.g., Spring sale announcement',
    description: 'e.g., Q2 launch, list A',
    subject: 'e.g., Introducing our spring sale',
  },
};

const REQUIRED = <span className="text-red-500"> *</span>;

/** The cards that make up an email: its name, type, sender, subject and body. */
export function EmailFormFields({
  kind,
  form,
  set,
  segmentId,
}: {
  kind: 'template' | 'campaign';
  form: EmailForm;
  set: (patch: Partial<EmailForm>) => void;
  /** Contacts to preview the email with come from this segment. */
  segmentId?: string;
}) {
  const {activeProject} = useActiveProject();
  const title = kind === 'template' ? 'Template' : 'Campaign';
  const placeholders = PLACEHOLDERS[kind];

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Basic information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">
                {title} name{REQUIRED}
              </Label>
              <Input
                id="name"
                type="text"
                value={form.name}
                onChange={e => set({name: e.target.value})}
                required
                placeholder={placeholders.name}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                type="text"
                value={form.description}
                onChange={e => set({description: e.target.value})}
                placeholder={placeholders.description}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{title} type</CardTitle>
            <CardDescription>Transactional {kind}s skip the subscription check and the footer.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-2">
              {EMAIL_TYPES.map(({value, label, description}) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={form.type === value}
                  onClick={() => set({type: value})}
                  className={`flex items-center justify-between w-full min-h-[44px] px-4 py-3 rounded-lg border-2 text-left transition-colors ${
                    form.type === value
                      ? 'border-neutral-900 bg-hover'
                      : 'border-neutral-200 hover:border-neutral-300'
                  }`}
                >
                  <span className="font-medium text-sm text-neutral-900 shrink-0">{label}</span>
                  <span className="text-xs text-neutral-500 ml-4 text-right">{description}</span>
                </button>
              ))}
            </div>
            {form.type === 'HEADLESS' && !detectUnsubscribeSignal(form.body) && <NoUnsubscribeLink />}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Email settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="subject">Subject line{REQUIRED}</Label>
            <Input
              id="subject"
              type="text"
              value={form.subject}
              onChange={e => set({subject: e.target.value})}
              required
              placeholder={placeholders.subject}
            />
            <p className="text-xs text-neutral-500">Use {'{{variableName}}'} for dynamic content</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <EmailDomainInput
              id="from"
              label="From email"
              value={form.from}
              onChange={from => set({from})}
              required
              placeholder="hello"
            />
            <div>
              <Label htmlFor="fromName">From name</Label>
              <Input
                id="fromName"
                type="text"
                value={form.fromName}
                onChange={e => set({fromName: e.target.value})}
                placeholder={activeProject?.name ?? 'Your Company'}
              />
              <p className="text-xs text-neutral-500 mt-1">
                The sender name that appears in the recipient&apos;s inbox. Defaults to your project name if not set.
              </p>
            </div>
            <EmailDomainInput
              id="replyTo"
              label="Reply-To email"
              value={form.replyTo}
              onChange={replyTo => set({replyTo})}
              // Replies go to the sender unless this is set; the domain has its own dropdown.
              placeholder={form.from.split('@')[0] || 'hello'}
            />
          </div>

          <TrackingOverrideSelect value={form.tracking} onChange={tracking => set({tracking})} appliesTo={kind} />
        </CardContent>
      </Card>

      <Card className="overflow-visible">
        <CardHeader>
          <CardTitle>Email body</CardTitle>
        </CardHeader>
        <CardContent>
          <EmailEditor value={form.body} onChange={body => set({body})} segmentId={segmentId} />
        </CardContent>
      </Card>
    </>
  );
}

function NoUnsubscribeLink() {
  return (
    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 overflow-hidden">
      <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-100/60 px-3 py-2">
        <TriangleAlert className="h-3.5 w-3.5 text-amber-600 shrink-0" />
        <p className="text-xs font-semibold text-amber-900">No unsubscribe link detected</p>
      </div>
      <div className="px-3 py-2.5 space-y-2">
        <p className="text-xs text-amber-800 leading-relaxed">
          You are responsible for providing recipients a way to opt out. Use the Plunk variables below to build your own
          footer.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {['unsubscribeUrl', 'manageUrl'].map(variable => (
            <code
              key={variable}
              className="inline-flex items-center rounded bg-amber-100 border border-amber-200 px-1.5 py-0.5 font-mono text-[11px] text-amber-900"
            >
              {`{{${variable}}}`}
            </code>
          ))}
        </div>
      </div>
    </div>
  );
}
