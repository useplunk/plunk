import type {Campaign} from '@plunk/db';
import type {CampaignSchemas} from '@plunk/shared';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import dayjs, {type Dayjs} from 'dayjs';
import {Calendar, Info, Send, TestTube, Users} from 'lucide-react';
import {useState} from 'react';
import {toast} from 'sonner';

import {formatCount, formatFullDateTime, pluralize} from '../../lib/format';
import {useProjectMembers} from '../../lib/hooks/useProjectMembers';
import {useSegments} from '../../lib/hooks/useSegments';
import {errorText, network} from '../../lib/network';

import {audienceLabel} from './CampaignAudience';

/** These send what is saved, so save the draft before opening one. */
interface SendDialogProps {
  campaign: Campaign;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function useAudienceLabel(campaign: Campaign) {
  const {data: segments} = useSegments();
  return audienceLabel(
    campaign,
    segments?.find(({id}) => id === campaign.segmentId),
  );
}

function Detail({label, children}: {label: string; children: React.ReactNode}) {
  return (
    <div className="grid grid-cols-[64px_1fr] gap-3 px-3 py-2.5">
      <span className="text-neutral-500">{label}</span>
      <span className="text-neutral-900 truncate">{children}</span>
    </div>
  );
}

export function TestEmailDialog({campaign, open, onOpenChange}: SendDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Send a preview</DialogTitle>
          <DialogDescription>Get a copy of this campaign in your inbox before sending it for real.</DialogDescription>
        </DialogHeader>
        <TestEmailForm campaign={campaign} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function TestEmailForm({campaign, onClose}: {campaign: Campaign; onClose: () => void}) {
  const {members} = useProjectMembers(campaign.projectId);
  const [email, setEmail] = useState('');
  const [isSending, setIsSending] = useState(false);

  const handleSend = async () => {
    setIsSending(true);
    try {
      await network.fetch<void, typeof CampaignSchemas.sendTest>('POST', `/campaigns/${campaign.id}/test`, {email});
      toast.success(`Test email sent to ${email}`);
      onClose();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t send the test email. Try again.'));
      setIsSending(false);
    }
  };

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="testEmail">Send to</Label>
        <Select value={email} onValueChange={setEmail}>
          <SelectTrigger id="testEmail">
            <SelectValue placeholder="Choose a teammate" />
          </SelectTrigger>
          <SelectContent>
            {members.map(member => (
              <SelectItem key={member.userId} value={member.email}>
                {member.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label className="text-neutral-500">Will arrive as</Label>
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 divide-y divide-neutral-200 text-sm">
          <Detail label="From">{campaign.from}</Detail>
          <Detail label="Subject">
            <span className="font-medium">[TEST]</span> {campaign.subject}
          </Detail>
        </div>
      </div>

      <p className="text-xs text-neutral-500 leading-relaxed">
        Variables like {'{{firstName}}'} aren{"'"}t replaced in previews. You{"'"}ll see them as written.
      </p>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" onClick={handleSend} disabled={isSending || !email}>
          <TestTube />
          {isSending ? 'Sending…' : 'Send preview'}
        </Button>
      </DialogFooter>
    </>
  );
}

export function SendNowDialog({campaign, open, onOpenChange, onSent}: SendDialogProps & {onSent: () => void}) {
  const audience = useAudienceLabel(campaign);
  const [isSending, setIsSending] = useState(false);

  const handleSend = async () => {
    setIsSending(true);
    try {
      await network.fetch<void>('POST', `/campaigns/${campaign.id}/send`);
      toast.success('Campaign is being sent!');
      onSent();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t send the campaign. Try again.'));
    } finally {
      setIsSending(false);
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ready to send?</DialogTitle>
          <DialogDescription>Review the details below, then send when you{"'"}re ready.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-5 py-6 text-center">
            <div className="flex items-center justify-center gap-2 text-neutral-500">
              <Users className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">Recipients</span>
            </div>
            <div className="mt-1.5 text-4xl font-bold text-neutral-900 tabular-nums">
              {formatCount(campaign.totalRecipients)}
            </div>
            <div className="mt-1 text-xs text-neutral-500">{audience}</div>
          </div>

          <div className="rounded-lg border border-neutral-200 divide-y divide-neutral-200 text-sm">
            <Detail label="From">{campaign.from}</Detail>
            <Detail label="Subject">{campaign.subject}</Detail>
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-neutral-50 px-3 py-2.5">
            <Info className="h-4 w-4 text-neutral-500 mt-0.5 shrink-0" />
            <p className="text-xs text-neutral-600 leading-relaxed">
              Sending takes a few minutes. You can cancel the campaign at any time while it{"'"}s still sending.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Not yet
          </Button>
          <Button onClick={handleSend} disabled={isSending}>
            <Send />
            Send to {pluralize(campaign.totalRecipients, 'contact')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const SCHEDULE_PRESETS: {label: string; at: () => Dayjs}[] = [
  {label: 'In 1 hour', at: () => dayjs().add(1, 'hour')},
  {label: 'In 3 hours', at: () => dayjs().add(3, 'hour')},
  {label: 'Tomorrow, 9 AM', at: () => dayjs().add(1, 'day').hour(9).startOf('hour')},
  {label: 'Tomorrow, 2 PM', at: () => dayjs().add(1, 'day').hour(14).startOf('hour')},
  {
    label: 'Next Monday',
    at: () =>
      dayjs()
        .add(8 - (dayjs().day() || 7), 'day')
        .hour(9)
        .startOf('hour'),
  },
  {label: 'In 1 week', at: () => dayjs().add(7, 'day').hour(9).startOf('hour')},
];

/** What a datetime-local input holds: the user's own time. */
const toInputValue = (date: Dayjs) => date.format('YYYY-MM-DDTHH:mm');

export function ScheduleDialog({campaign, open, onOpenChange, onSent}: SendDialogProps & {onSent: () => void}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Schedule for later</DialogTitle>
          <DialogDescription>
            Pick a time and Plunk will send it for you. Times shown in{' '}
            {Intl.DateTimeFormat().resolvedOptions().timeZone}.
          </DialogDescription>
        </DialogHeader>
        <ScheduleForm campaign={campaign} onClose={() => onOpenChange(false)} onSent={onSent} />
      </DialogContent>
    </Dialog>
  );
}

function ScheduleForm({campaign, onClose, onSent}: {campaign: Campaign; onClose: () => void; onSent: () => void}) {
  const audience = useAudienceLabel(campaign);
  const [time, setTime] = useState('');
  const [preset, setPreset] = useState<string | null>(null);

  const handleSchedule = async () => {
    const date = new Date(time);
    if (date.getTime() <= Date.now()) {
      toast.error('Scheduled time must be in the future');
      return;
    }

    try {
      await network.fetch<void, typeof CampaignSchemas.schedule>('POST', `/campaigns/${campaign.id}/send`, {
        scheduledFor: date.toISOString(),
      });
      toast.success(`Campaign scheduled for ${formatFullDateTime(date)}`);
      onClose();
      onSent();
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t schedule the campaign. Try again.'));
    }
  };

  return (
    <>
      <div className="space-y-5 py-2">
        <div className="space-y-2">
          <Label>Quick options</Label>
          <div className="grid grid-cols-2 gap-2">
            {SCHEDULE_PRESETS.map(({label, at}) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setTime(toInputValue(at()));
                  setPreset(label);
                }}
                className={`min-h-[40px] px-3 py-2 rounded-lg border text-sm text-left transition-colors ${
                  preset === label
                    ? 'border-neutral-900 bg-neutral-50 text-neutral-900 font-medium'
                    : 'border-neutral-200 text-neutral-700 hover:border-neutral-400 hover:text-neutral-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="scheduledDateTime">Or pick an exact time</Label>
          <Input
            id="scheduledDateTime"
            type="datetime-local"
            value={time}
            onChange={e => {
              setTime(e.target.value);
              setPreset(null);
            }}
            min={toInputValue(dayjs())}
          />
        </div>

        {time && (
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 divide-y divide-neutral-200">
            <div className="px-4 py-3">
              <div className="flex items-center gap-2 text-neutral-500">
                <Calendar className="h-3.5 w-3.5" />
                <span className="text-xs font-medium uppercase tracking-wide">Sending on</span>
              </div>
              <p className="mt-1 text-base font-semibold text-neutral-900">{formatFullDateTime(new Date(time))}</p>
            </div>
            {campaign.totalRecipients > 0 && (
              <div className="px-4 py-3">
                <div className="flex items-center gap-2 text-neutral-500">
                  <Users className="h-3.5 w-3.5" />
                  <span className="text-xs font-medium uppercase tracking-wide">To</span>
                </div>
                <p className="mt-1 text-sm text-neutral-900">
                  <span className="font-semibold tabular-nums">{formatCount(campaign.totalRecipients)}</span>
                  <span className="text-neutral-600">
                    {campaign.totalRecipients === 1 ? ' recipient in ' : ' recipients in '}
                  </span>
                  {audience}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <p className="text-xs text-neutral-500 leading-relaxed">
        You can edit or cancel this campaign anytime before it sends.
      </p>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Not yet
        </Button>
        <Button type="button" onClick={handleSchedule} disabled={!time}>
          <Calendar />
          Schedule send
        </Button>
      </DialogFooter>
    </>
  );
}
