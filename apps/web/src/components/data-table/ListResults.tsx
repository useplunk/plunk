import {Card, CardContent, LoadingState} from '@plunk/ui';
import type {LucideIcon} from 'lucide-react';
import type {ReactNode} from 'react';

import {DataTable} from './DataTable';
import type {DataTableView} from './DataTableViewSwitcher';
import {NoResultsState} from './NoResultsState';
import {Pagination, type PaginationProps} from './Pagination';
import type {ListTable} from './listFeatures';

/** A list's rows as cards or a table, or what to show when there are none. */
export function ListResults<T extends {id: string}>({
  list: {table, view, isLoading, pagination},
  icon,
  itemNoun,
  onClearFilters,
  empty,
  renderCard,
}: {
  list: {table: ListTable<T>; view: DataTableView; isLoading: boolean; pagination?: PaginationProps};
  icon: LucideIcon;
  /** Plural, e.g. "templates". */
  itemNoun: string;
  /** Set while a search or filter narrows the list; an empty list then offers to clear them. */
  onClearFilters?: () => void;
  /** Shown when there are no items at all. */
  empty: ReactNode;
  renderCard: (item: T) => ReactNode;
}) {
  const rows = table.getRowModel().rows;

  if (isLoading || rows.length === 0) {
    return (
      <Card>
        <CardContent className={isLoading ? 'pt-6' : undefined}>
          {isLoading ? (
            <LoadingState />
          ) : onClearFilters ? (
            <NoResultsState icon={icon} itemNoun={itemNoun} onClear={onClearFilters} />
          ) : (
            empty
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {view === 'card' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{rows.map(row => renderCard(row.original))}</div>
      ) : (
        <Card>
          <CardContent className="p-0">
            <DataTable table={table} />
          </CardContent>
        </Card>
      )}
      {pagination && <Pagination {...pagination} />}
    </div>
  );
}
