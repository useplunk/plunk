import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  IconSpinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@plunk/ui';
import {Database, Trash2, Zap} from 'lucide-react';
import {useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {formatCount, pluralize} from '../../lib/format';
import {useContactFields} from '../../lib/hooks/useContacts';
import {useEventNames} from '../../lib/hooks/useEventNames';
import {errorText, network} from '../../lib/network';

type NamedItem = {id: string; name: string};

interface FieldUsage {
  usedInSegments: NamedItem[];
  usedInCampaigns: NamedItem[];
  contactCount: number;
  canDelete: boolean;
}

interface EventUsage {
  usedInSegments: NamedItem[];
  usedInWorkflows: NamedItem[];
  totalCount: number;
  uniqueContacts: number;
  canDelete: boolean;
}

/** How much a field or event holds, and what uses it. While anything uses it, it can't be deleted. */
interface Usage {
  figures: [label: string, value: number][];
  users: {kind: string; items: NamedItem[]}[];
  canDelete: boolean;
}

const DATA_FIELD = 'data.';
const SYSTEM_EVENTS = ['email.', 'segment.', 'contact.'];

const KINDS = {
  field: {
    path: (name: string) => `/contacts/fields/${encodeURIComponent(name)}`,
    consequence: 'The field is removed from every contact that has it. This can’t be undone.',
    usage: (usage: FieldUsage): Usage => ({
      figures: [['Contacts with this field', usage.contactCount]],
      users: [
        {kind: 'Segment', items: usage.usedInSegments},
        {kind: 'Campaign', items: usage.usedInCampaigns},
      ],
      canDelete: usage.canDelete,
    }),
    deleted: (result: {deletedFrom: number}) => `Field deleted from ${pluralize(result.deletedFrom, 'contact')}`,
  },
  event: {
    path: (name: string) => `/events/${encodeURIComponent(name)}`,
    consequence: 'Every recorded instance of this event is deleted. This can’t be undone.',
    usage: (usage: EventUsage): Usage => ({
      figures: [
        ['Recorded events', usage.totalCount],
        ['Unique contacts', usage.uniqueContacts],
      ],
      users: [
        {kind: 'Segment', items: usage.usedInSegments},
        {kind: 'Workflow', items: usage.usedInWorkflows},
      ],
      canDelete: usage.canDelete,
    }),
    deleted: (result: {deletedCount: number}) => `${pluralize(result.deletedCount, 'event')} deleted`,
  },
};

type Deletion = {kind: keyof typeof KINDS; name: string};

const fieldLabel = (field: string) => field.slice(DATA_FIELD.length);

/** Settings → Data: the custom contact fields and events the project has collected. */
export function DataSettings() {
  const [deleting, setDeleting] = useState<Deletion | null>(null);
  const {fieldDetails, mutate: mutateFields} = useContactFields();
  const {eventNames, mutate: mutateEvents} = useEventNames();

  const customFields = fieldDetails.filter(field => field.field.startsWith(DATA_FIELD));
  const customEvents = eventNames.filter(name => !SYSTEM_EVENTS.some(prefix => name.startsWith(prefix)));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Custom contact fields</CardTitle>
          <CardDescription>
            Fields set on contacts through the API. A field used by a segment or campaign can’t be deleted.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {customFields.length === 0 ? (
            <EmptyState
              icon={Database}
              title="No custom fields"
              description="Custom fields appear here once contacts have data properties set via the API."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Field name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Coverage</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customFields.map(({field, type, coverage}) => (
                  <TableRow key={field}>
                    <TableCell className="font-mono text-sm">{fieldLabel(field)}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{type}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-neutral-500">
                      {coverage === null ? '—' : `${coverage}%`}
                    </TableCell>
                    <TableCell className="text-right">
                      <DeleteButton
                        label={fieldLabel(field)}
                        onClick={() => setDeleting({kind: 'field', name: field})}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Custom events</CardTitle>
          <CardDescription>
            Events your contacts have triggered. An event used by a segment or workflow can’t be deleted, and neither
            can system events (email.*, segment.*).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {customEvents.length === 0 ? (
            <EmptyState
              icon={Zap}
              title="No custom events"
              description="Custom events appear here once your contacts trigger events via the API."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event name</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customEvents.map(name => (
                  <TableRow key={name}>
                    <TableCell className="font-mono text-sm">{name}</TableCell>
                    <TableCell className="text-right">
                      <DeleteButton label={name} onClick={() => setDeleting({kind: 'event', name})} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <DeleteDataDialog
        deletion={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          void mutateFields();
          void mutateEvents();
        }}
      />
    </div>
  );
}

function DeleteButton({label, onClick}: {label: string; onClick: () => void}) {
  return (
    <Button variant="ghost" size="sm" aria-label={`Delete ${label}`} onClick={onClick}>
      <Trash2 />
    </Button>
  );
}

function DeleteDataDialog({
  deletion,
  onClose,
  onDeleted,
}: {
  deletion: Deletion | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const kind = KINDS[deletion?.kind ?? 'field'];
  const path = deletion && kind.path(deletion.name);
  const {data} = useSWR<FieldUsage & EventUsage>(path && `${path}/usage`);
  const usage = data && kind.usage(data);

  const handleDelete = async () => {
    if (!path) return;
    try {
      toast.success(kind.deleted(await network.fetch<{deletedFrom: number; deletedCount: number}>('DELETE', path)));
      onDeleted();
    } catch (error) {
      toast.error(errorText(error, `Couldn’t delete the ${deletion.kind}. Try again.`));
    }
  };

  return (
    <ConfirmDialog
      open={deletion !== null}
      onOpenChange={open => !open && onClose()}
      onConfirm={handleDelete}
      title={`Delete ${deletion?.kind === 'field' ? fieldLabel(deletion.name) : deletion?.name}?`}
      description={kind.consequence}
      details={usage ? <UsageDetails {...usage} /> : <UsagePending kind={deletion?.kind} />}
      confirmDisabled={!usage?.canDelete}
      confirmText={`Delete ${deletion?.kind}`}
      loadingText="Deleting…"
      variant="destructive"
    />
  );
}

function UsagePending({kind}: {kind?: string}) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2.5 text-sm text-neutral-500">
      <IconSpinner size="sm" />
      Checking where this {kind} is used…
    </div>
  );
}

function UsageDetails({figures, users, canDelete}: Usage) {
  const rows = [...figures, ...users.map(({kind, items}) => [`Used in ${kind.toLowerCase()}s`, items.length] as const)];

  return (
    <div className="space-y-3">
      <dl className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between px-3 py-2">
            <dt className="text-neutral-500">{label}</dt>
            <dd className="font-medium tabular-nums text-neutral-900">{formatCount(value)}</dd>
          </div>
        ))}
      </dl>

      {!canDelete && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm">
          <p className="font-medium text-red-700">Remove it from these first</p>
          <ul className="mt-1.5 space-y-0.5 text-red-700/80">
            {users.flatMap(({kind, items}) =>
              items.map(item => (
                <li key={`${kind}-${item.id}`} className="truncate">
                  <span className="text-red-700/60">{kind} · </span>
                  {item.name}
                </li>
              )),
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
