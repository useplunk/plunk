import {detectUnsubscribeSignal} from '@plunk/shared';
import {Card, CardContent, CardHeader, CardTitle, Input, Label, RadioGroup, RadioGroupItem} from '@plunk/ui';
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
    subject: 'e.g., Welcome to Acme, {{firstName}}',
  },
  campaign: {
    name: 'e.g., Spring sale announcement',
    description: 'e.g., Q2 launch, list A',
    subject: 'e.g., {{firstName}}, our spring sale is on',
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
  const lacksUnsubscribeLink = form.type === 'HEADLESS' && !detectUnsubscribeSignal(form.body);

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
          </CardHeader>
          <CardContent>
            <RadioGroup
              aria-label={`${title} type`}
              value={form.type}
              onValueChange={type => set({type: type as EmailForm['type']})}
              className="-my-2 gap-1"
            >
              {EMAIL_TYPES.map(({value, label, description}) => (
                <label
                  key={value}
                  htmlFor={`type-${value}`}
                  className="-mx-3 flex cursor-pointer items-start gap-3 rounded-md px-3 py-2 transition-colors hover:bg-hover"
                >
                  <RadioGroupItem id={`type-${value}`} value={value} className="mt-0.5 border-neutral-300" />
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium text-neutral-900">{label}</div>
                    {value === 'HEADLESS' && lacksUnsubscribeLink ? (
                      <div className="flex gap-1.5 text-xs text-amber-700">
                        <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
                        <span>
                          No unsubscribe link yet. Add <code>{'{{unsubscribeUrl}}'}</code> to the body.
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs text-neutral-500">{description}</div>
                    )}
                  </div>
                </label>
              ))}
            </RadioGroup>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Email settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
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
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <EmailDomainInput
              id="from"
              label="From email"
              value={form.from}
              onChange={from => set({from})}
              required
              isSender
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
