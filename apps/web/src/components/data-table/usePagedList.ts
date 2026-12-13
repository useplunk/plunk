import type {PaginatedResponse} from '@plunk/types';
import type {RowSelectionState, SortingState} from '@tanstack/react-table';
import {useState} from 'react';
import useSWR from 'swr';

import {formatCount} from '../../lib/format';
import {useScopedState} from '../../lib/hooks/useScopedState';

import {listUrl} from './listUrl';
import type {PaginationProps} from './Pagination';
import {useListSearch} from './useListSearch';
import {type ListTableOptions, useListTable} from './useListTable';

const PAGE_SIZE = 20;
const NO_SELECTION: RowSelectionState = {};

/**
 * A list whose search, filters, sorting and pages are resolved by the API. The page belongs to one
 * search, filter and order, and the selection to the rows on screen, so changing any of them starts
 * over.
 */
export function usePagedList<T extends {id: string}, R extends PaginatedResponse<T> = PaginatedResponse<T>>({
  endpoint,
  params = {},
  ...options
}: ListTableOptions<T> & {
  endpoint: string;
  /** The page's own filters, as the API names them. */
  params?: Record<string, string | null | undefined>;
}) {
  const search = useListSearch();
  const [sorting, setSorting] = useState<SortingState>([]);
  const sort = sorting[0];

  const query = {...params, search: search.value, sort: sort?.id, dir: sort && (sort.desc ? 'desc' : 'asc')};
  const [page, setPage] = useScopedState(listUrl(endpoint, query), 1);
  const key = listUrl(endpoint, {...query, page, pageSize: PAGE_SIZE});

  const {data, mutate, isLoading} = useSWR<R>(key, {revalidateOnFocus: false, keepPreviousData: true});
  const [rowSelection, setRowSelection] = useScopedState(key, NO_SELECTION);

  // Deleting the last rows of the last page leaves it empty; go to the page that is now the last.
  if (data && !isLoading && data.totalPages > 0 && page > data.totalPages) setPage(data.totalPages);

  const rows = data?.data ?? [];
  const list = useListTable<T>({
    ...options,
    rows,
    sorting,
    onSortingChange: setSorting,
    rowSelection,
    onRowSelectionChange: setRowSelection,
  });

  const pagination: PaginationProps | undefined = data && {
    summary: `Showing ${formatCount((page - 1) * data.pageSize + 1)} to ${formatCount(
      Math.min(page * data.pageSize, data.total),
    )} of ${formatCount(data.total)} ${options.name}`,
    page,
    totalPages: data.totalPages,
    onPrevious: page > 1 ? () => setPage(page - 1) : undefined,
    onNext: page < data.totalPages ? () => setPage(page + 1) : undefined,
  };

  return {
    ...list,
    data,
    isLoading: !data && isLoading,
    refresh: () => void mutate(),
    search,
    pagination,
    selectedIds: list.table.getSelectedRowModel().rows.map(row => row.id),
    clearSelection: () => setRowSelection(NO_SELECTION),
  };
}
