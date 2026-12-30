import type {Contact, Segment} from '@plunk/db';
import {conditionFilters, type SegmentSchemas} from '@plunk/shared';
import type {PaginatedResponse} from '@plunk/types';
import type {FilterCondition} from '@plunk/shared';
import {Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, LoadingState} from '@plunk/ui';
import {
  Database,
  Filter,
  Group,
  Layers,
  type LucideIcon,
  RefreshCw,
  Save,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import {NextSeo} from '../../components/NextSeo';
import Link from 'next/link';
import {useRouter} from 'next/router';
import {type FormEvent, useState} from 'react';
import {toast} from 'sonner';
import useSWR from 'swr';

import {DashboardLayout} from '../../components/DashboardLayout';
import {DateTooltip} from '../../components/DateTooltip';
import {DeleteDialog} from '../../components/DeleteDialogs';
import {PageHeader} from '../../components/PageHeader';
import {Pagination} from '../../components/data-table';
import {ContactPicker} from '../../components/segments/ContactPicker';
import {SegmentFormFields} from '../../components/segments/SegmentFormFields';
import {SegmentTypeBadge} from '../../components/segments/SegmentTypeBadge';
import {ContactStatusIcon} from '../../lib/contactStatus';
import {formatCount, pluralize} from '../../lib/format';
import {useEditForm} from '../../lib/hooks/useEditForm';
import {errorText, network} from '../../lib/network';
import {addSegmentMembers, type NewMember, segmentToForm} from '../../lib/segmentForm';

export default function SegmentPage() {
  const id = useRouter().query.id as string | undefined;
  const {data: segment, mutate, isLoading} = useSWR<Segment>(id ? `/segments/${id}` : null);

  if (!id || isLoading) {
    return (
      <DashboardLayout>
        <LoadingState />
      </DashboardLayout>
    );
  }

  if (!segment) {
    return (
      <DashboardLayout>
        <EmptyState
          icon={Layers}
          title="Segment not found"
          description="The segment you're looking for doesn't exist or has been deleted."
          action={
            <Button asChild>
              <Link href="/segments">Back to segments</Link>
            </Button>
          }
        />
      </DashboardLayout>
    );
  }

  return <SegmentDetails key={segment.id} segment={segment} refresh={() => mutate()} />;
}

function SegmentDetails({segment, refresh}: {segment: Segment; refresh: () => Promise<unknown>}) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const isDynamic = segment.type === 'DYNAMIC';
  const condition = segment.condition as unknown as FilterCondition | null;

  const {form, set, isDirty, isSaving, submit} = useEditForm({
    saved: segmentToForm(segment),
    save: async ({condition, ...details}) => {
      await network.fetch<Segment, typeof SegmentSchemas.update>('PATCH', `/segments/${segment.id}`, {
        ...details,
        ...(isDynamic && {condition}),
      });
      await refresh();
      toast.success('Segment updated');
    },
    failedText: 'Couldn’t save the segment. Try again.',
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  return (
    <DashboardLayout>
      <NextSeo title={segment.name} />
      <div className="space-y-6">
        <PageHeader
          title={segment.name}
          badge={<SegmentTypeBadge type={segment.type} />}
          description={segment.description}
          backHref="/segments"
        >
          <Button variant="destructive" onClick={() => setIsDeleting(true)}>
            <Trash2 />
            Delete segment
          </Button>
        </PageHeader>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              <SegmentFormFields form={form} set={set} isDynamic={isDynamic} segmentId={segment.id} />
              <div className="flex items-center justify-end">
                <Button type="submit" disabled={isSaving || !isDirty}>
                  <Save />
                  {isSaving ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </form>

            <SegmentMembers segment={segment} refresh={refresh} />
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Statistics</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Stat icon={Users} label="Members" value={segment.memberCount} />
                {isDynamic && (
                  <>
                    <Stat icon={Filter} label="Filters" value={conditionFilters(condition).length} />
                    <Stat icon={Group} label="Groups" value={condition?.groups.length ?? 0} />
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-start gap-3">
                  <Database className="h-5 w-5 text-neutral-500 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-neutral-900">Segment ID</p>
                    <p className="text-xs text-neutral-500 font-mono break-all">{segment.id}</p>
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium text-neutral-900">Created</p>
                  <DateTooltip date={segment.createdAt} className="text-sm text-neutral-500" />
                </div>

                <div>
                  <p className="text-sm font-medium text-neutral-900">Last updated</p>
                  <DateTooltip date={segment.updatedAt} className="text-sm text-neutral-500" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <DeleteDialog
        kind="segment"
        item={isDeleting ? {id: segment.id, label: segment.name} : null}
        onClose={() => setIsDeleting(false)}
        onDeleted={() => void router.push('/segments')}
      />
    </DashboardLayout>
  );
}

function Stat({icon: Icon, label, value}: {icon: LucideIcon; label: string; value: number}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-neutral-500" />
        <span className="text-sm text-neutral-600">{label}</span>
      </div>
      <span className="text-lg font-semibold tabular-nums text-neutral-900">{formatCount(value)}</span>
    </div>
  );
}

/** Who is in the segment. A static one is edited here; a dynamic one follows its filters. */
function SegmentMembers({segment, refresh}: {segment: Segment; refresh: () => Promise<unknown>}) {
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<NewMember[]>([]);
  const [busy, setBusy] = useState<'adding' | 'computing' | {removing: string} | null>(null);
  const isDynamic = segment.type === 'DYNAMIC';

  const {data, isLoading, mutate} = useSWR<PaginatedResponse<Contact>>(
    `/segments/${segment.id}/contacts?page=${page}&pageSize=10`,
    {keepPreviousData: true},
  );

  /** Runs a change to the members and shows what it says it did. */
  const change = async (kind: NonNullable<typeof busy>, action: () => Promise<string>, failedText: string) => {
    setBusy(kind);
    try {
      toast.success(await action());
    } catch (error) {
      toast.error(errorText(error, failedText));
    } finally {
      setBusy(null);
      void refresh();
      void mutate();
    }
  };

  const add = (members: NewMember[]) =>
    change(
      'adding',
      async () => {
        const result = await addSegmentMembers(segment.id, members);
        setPicked([]);
        return result;
      },
      'Couldn’t add those contacts. Try again.',
    );

  const remove = (email: string) =>
    change(
      {removing: email},
      async () => {
        await network.fetch<unknown, typeof SegmentSchemas.removeMembers>('DELETE', `/segments/${segment.id}/members`, {
          emails: [email],
        });
        return `Removed ${email} from segment`;
      },
      'Couldn’t remove the contact. Try again.',
    );

  const recompute = () =>
    change(
      'computing',
      async () => {
        const result = await network.fetch<{added: number; removed: number; total: number}>(
          'POST',
          `/segments/${segment.id}/compute`,
        );
        return `Membership updated: ${result.added} added, ${result.removed} removed, ${result.total} total`;
      },
      'Couldn’t recompute membership. Try again.',
    );

  return (
    <>
      {!isDynamic && (
        <Card>
          <CardHeader>
            <CardTitle>Add members</CardTitle>
            <CardDescription>Search and select contacts, or paste a list of emails</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ContactPicker
              selected={picked}
              onChange={setPicked}
              onPaste={add}
              existing={data?.data.map(contact => contact.email)}
            />
            {picked.length > 0 && (
              <Button type="button" onClick={() => void add(picked)} disabled={busy === 'adding'} className="w-full">
                {busy === 'adding' ? 'Adding…' : `Add ${pluralize(picked.length, 'contact')}`}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{isDynamic ? 'Matching contacts' : 'Members'}</CardTitle>
              <CardDescription>
                {isDynamic ? "Contacts that match this segment's filters" : 'Contacts in this static segment'}
              </CardDescription>
            </div>
            {isDynamic && segment.trackMembership && (
              <Button variant="outline" size="sm" onClick={() => void recompute()} disabled={busy === 'computing'}>
                <RefreshCw className={busy === 'computing' ? 'animate-spin' : ''} />
                {busy === 'computing' ? 'Computing…' : 'Recompute'}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <LoadingState />
          ) : !data?.data.length ? (
            <EmptyState
              icon={Users}
              title={isDynamic ? 'No contacts match' : 'No members yet'}
              description={
                isDynamic
                  ? 'No contacts currently match these filter conditions.'
                  : 'Add contacts to this segment to get started.'
              }
            />
          ) : (
            <div className="space-y-2">
              {data.data.map(contact => (
                <div key={contact.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex min-w-0 items-center gap-2">
                    <ContactStatusIcon contact={contact} />
                    <span className="text-sm font-medium truncate">{contact.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/contacts/${contact.id}`}>View</Link>
                    </Button>
                    {!isDynamic && (
                      <Button
                        variant="destructiveGhost"
                        size="sm"
                        aria-label={`Remove ${contact.email}`}
                        onClick={() => void remove(contact.email)}
                        disabled={typeof busy === 'object' && busy?.removing === contact.email}
                      >
                        <UserMinus />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <Pagination
            page={page}
            totalPages={data?.totalPages}
            onPrevious={page > 1 ? () => setPage(page - 1) : undefined}
            onNext={data && page < data.totalPages ? () => setPage(page + 1) : undefined}
          />
        </CardContent>
      </Card>
    </>
  );
}
