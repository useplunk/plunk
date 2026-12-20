import type {Template} from '@plunk/db';
import type {CampaignListItem, PaginatedResponse} from '@plunk/types';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  LoadingState,
} from '@plunk/ui';
import {ArrowLeft, FileText, Megaphone} from 'lucide-react';
import {useRouter} from 'next/router';
import {useState} from 'react';
import useSWR from 'swr';

import {type CampaignSourceKind, type CopyableField, createCampaignUrl} from '../../lib/campaignSource';
import {useScopedState} from '../../lib/hooks/useScopedState';
import {EMAIL_TYPES, EmailTypeBadge} from '../EmailTypeBadge';
import {FilterPill, listUrl, Pagination, SearchInput, useListSearch} from '../data-table';

import {CampaignAudience} from './CampaignAudience';
import {CAMPAIGN_STATUS_OPTIONS, CampaignStatusBadge} from './CampaignStatusBadge';

type Source = Template | CampaignListItem;

const KINDS = {
  template: {
    endpoint: '/templates',
    icon: FileText,
    description: 'Choose a template to start your campaign with',
    filter: {
      title: 'Type',
      param: 'type',
      options: EMAIL_TYPES,
    },
    emptyDescription: 'Create a template first to use this feature.',
  },
  campaign: {
    endpoint: '/campaigns',
    icon: Megaphone,
    description: 'Choose a previous campaign to use as a starting point',
    filter: {title: 'Status', param: 'status', options: CAMPAIGN_STATUS_OPTIONS},
    emptyDescription: 'Create your first campaign to get started.',
  },
};

const FIELDS: {field: CopyableField; label: string}[] = [
  {field: 'subject', label: 'Email subject'},
  {field: 'body', label: 'Email body'},
  {field: 'from', label: 'From email'},
  {field: 'fromName', label: 'From name'},
  {field: 'replyTo', label: 'Reply-To email'},
  {field: 'audience', label: 'Audience settings'},
];

const isCampaign = (source: Source): source is CampaignListItem => 'audienceType' in source;

function SourceBadge({source}: {source: Source}) {
  if (isCampaign(source)) return <CampaignStatusBadge status={source.status} />;
  return <EmailTypeBadge type={source.type} />;
}

/** Starts a new campaign from a template or an earlier campaign: pick one, then what to copy from it. */
export function StartFromDialog({
  kind,
  open,
  onOpenChange,
}: {
  kind: CampaignSourceKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
        {/* Mounted with the dialog, so every opening starts at the list. */}
        <Steps kind={kind} />
      </DialogContent>
    </Dialog>
  );
}

function Steps({kind}: {kind: CampaignSourceKind}) {
  const [source, setSource] = useState<Source | null>(null);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {source && (
            <Button variant="ghost" size="icon" aria-label="Back" onClick={() => setSource(null)}>
              <ArrowLeft />
            </Button>
          )}
          {source ? 'Choose what to copy' : `Select a ${kind}`}
        </DialogTitle>
        <DialogDescription>
          {source ? `Select which parts of the ${kind} you want to use` : KINDS[kind].description}
        </DialogDescription>
      </DialogHeader>

      {source ? (
        <CopyFields kind={kind} source={source} onBack={() => setSource(null)} />
      ) : (
        <SourceList kind={kind} onSelect={setSource} />
      )}
    </>
  );
}

function SourceList({kind, onSelect}: {kind: CampaignSourceKind; onSelect: (source: Source) => void}) {
  const {endpoint, icon, filter, emptyDescription} = KINDS[kind];
  const search = useListSearch();
  const [filterValue, setFilterValue] = useState<string | null>(null);

  const query = {search: search.value, [filter.param]: filterValue, pageSize: 10};
  const [page, setPage] = useScopedState(listUrl(endpoint, query), 1);
  const {data, isLoading} = useSWR<PaginatedResponse<Source>>(listUrl(endpoint, {...query, page}), {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });

  return (
    <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
      <div className="flex items-center gap-2 p-0.5">
        <SearchInput
          value={search.input}
          onChange={search.setInput}
          onClear={search.clear}
          placeholder={`Search ${kind}s…`}
          className="flex-1"
        />
        <FilterPill
          title={filter.title}
          multiple={false}
          options={filter.options}
          selected={filterValue ? [filterValue] : []}
          onChange={([next]) => setFilterValue(next ?? null)}
        />
      </div>

      <div className="flex-1 overflow-y-auto space-y-3">
        {!data && isLoading && <LoadingState />}
        {data?.data.length === 0 && (
          <EmptyState
            icon={icon}
            title={`No ${kind}s found`}
            description={search.value || filterValue ? 'Try another search or filter.' : emptyDescription}
          />
        )}
        {data?.data.map(source => (
          <button
            key={source.id}
            type="button"
            onClick={() => onSelect(source)}
            className="block w-full rounded-lg border border-neutral-200 bg-white p-4 text-left transition-colors hover:border-neutral-400 focus-visible:outline-none focus-visible:border-neutral-900"
          >
            <span className="flex items-center gap-2">
              <span className="truncate font-semibold text-neutral-900">{source.name}</span>
              <SourceBadge source={source} />
            </span>
            {source.description && (
              <span className="mt-0.5 block truncate text-xs text-neutral-500">{source.description}</span>
            )}
            <span className="mt-2 block truncate text-sm text-neutral-900">{source.subject}</span>
            {isCampaign(source) ? (
              <CampaignAudience campaign={source} className="mt-0.5 text-xs" />
            ) : (
              <span className="mt-0.5 block truncate text-xs text-neutral-500">{source.from}</span>
            )}
          </button>
        ))}
      </div>

      {data && (
        <Pagination
          page={page}
          totalPages={data.totalPages}
          onPrevious={page > 1 ? () => setPage(page - 1) : undefined}
          onNext={page < data.totalPages ? () => setPage(page + 1) : undefined}
          isLoading={isLoading}
          className="border-t border-neutral-200 pt-3"
        />
      )}
    </div>
  );
}

function CopyFields({kind, source, onBack}: {kind: CampaignSourceKind; source: Source; onBack: () => void}) {
  const router = useRouter();
  const available = FIELDS.filter(({field}) => field !== 'audience' || isCampaign(source));
  const [selected, setSelected] = useState(() => new Set(available.map(({field}) => field)));

  const toggle = (field: CopyableField) =>
    setSelected(current => {
      const next = new Set(current);
      if (!next.delete(field)) next.add(field);
      return next;
    });

  const preview = (field: CopyableField) => {
    if (field === 'body') return 'Full email content and design';
    if (field === 'audience') return isCampaign(source) && <CampaignAudience campaign={source} />;
    return source[field];
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto pr-2">
        <div className="flex items-center gap-2 border-b border-neutral-100 pb-4">
          <span className="text-sm font-medium text-neutral-900">{source.name}</span>
          <SourceBadge source={source} />
        </div>
        <div className="divide-y divide-neutral-100">
          {available.map(({field, label}) => (
            <label key={field} className="flex cursor-pointer items-center gap-3 py-3">
              <Checkbox checked={selected.has(field)} onCheckedChange={() => toggle(field)} aria-label={label} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-neutral-900">{label}</span>
                <span className="mt-0.5 block truncate text-xs text-neutral-400">{preview(field)}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex gap-3 pt-4 border-t mt-4">
        <Button variant="outline" onClick={onBack} className="flex-1">
          Back
        </Button>
        <Button
          className="flex-1"
          disabled={selected.size === 0}
          onClick={() => void router.push(createCampaignUrl(kind, source.id, [...selected]))}
        >
          Create campaign
        </Button>
      </div>
    </div>
  );
}
