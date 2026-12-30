import type {RowData} from '@tanstack/react-table';
import type {ReactNode} from 'react';

import {DataTableViewOptions} from './DataTableViewOptions';
import {type DataTableView, DataTableViewSwitcher} from './DataTableViewSwitcher';
import {SearchInput} from './SearchInput';
import type {ListTable} from './listFeatures';

/** The row of 32px controls above a list: search, the page's filters, then how the list is shown. */
export function ListToolbar<T extends RowData>({
  list: {table, view, setView},
  search,
  placeholder,
  children,
}: {
  list: {table: ListTable<T>; view: DataTableView; setView: (view: DataTableView) => void};
  search: {input: string; setInput: (value: string) => void; clear: () => void};
  placeholder: string;
  /** Filter pills and scope toggles. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
      <SearchInput
        value={search.input}
        onChange={search.setInput}
        onClear={search.clear}
        placeholder={placeholder}
        className="flex-1"
      />
      <div className="flex items-center gap-2 shrink-0">
        {children}
        {view === 'table' && <DataTableViewOptions table={table} />}
        <span className="hidden sm:block h-5 w-px bg-neutral-200" aria-hidden="true" />
        <DataTableViewSwitcher view={view} onChange={setView} />
      </div>
    </div>
  );
}
