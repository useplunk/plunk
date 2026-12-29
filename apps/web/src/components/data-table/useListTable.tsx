import {Checkbox} from '@plunk/ui';
import {
  type ColumnDef,
  columnVisibilityFeature,
  type ColumnVisibilityState,
  createSortedRowModel,
  type OnChangeFn,
  rowSelectionFeature,
  type RowData,
  type RowSelectionState,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_datetime,
  sortFn_text,
  type SortingState,
  type Table,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import {type ReactNode, useMemo} from 'react';

import {useColumnVisibility} from '../../lib/hooks/useColumnVisibility';
import {usePersistentState} from '../../lib/hooks/usePersistentState';
import {useShiftClickSelection} from '../../lib/hooks/useShiftClickSelection';

import {type DataTableView, isDataTableView} from './DataTableViewSwitcher';

/** The parts of the table library our lists use. A sort function is picked by the type of a column's values. */
const listFeatures = tableFeatures({
  columnVisibilityFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {alphanumeric: sortFn_alphanumeric, datetime: sortFn_datetime, text: sortFn_text},
});

export type ListFeatures = typeof listFeatures;
export type ListTable<T extends RowData> = Table<ListFeatures, T>;
export type ListColumn<T extends RowData> = ColumnDef<ListFeatures, T, unknown>;

/** Everything a list page is made of, whichever way it loads its rows. */
export interface ListTableOptions<T extends RowData> {
  /** Names the stored view and column choices. */
  name: string;
  /** Declared outside the component: new column objects remount every cell. */
  columns: ListColumn<T>[];
  /** What a row is called in its checkbox label. */
  rowLabel: (row: T) => string;
  rowActions: (row: T) => ReactNode;
  defaultView?: DataTableView;
  /** Columns that start hidden. */
  defaultVisibility?: ColumnVisibilityState;
}

const ALL_VISIBLE: ColumnVisibilityState = {};
const NO_SELECTION: RowSelectionState = {};

const selectColumn: ListColumn<RowData> = {
  id: 'select',
  enableSorting: false,
  enableHiding: false,
  meta: {label: 'Select', headClassName: 'w-10', cellClassName: 'w-10'},
  header: ({table}) => (
    <Checkbox
      aria-label="Select all rows on this page"
      checked={table.getIsAllPageRowsSelected() || (table.getIsSomePageRowsSelected() ? 'indeterminate' : false)}
      onCheckedChange={value => table.toggleAllPageRowsSelected(!!value)}
    />
  ),
  cell: ({row, table}) => (
    <Checkbox
      aria-label={`Select ${table.options.meta?.rowLabel(row.original)}`}
      checked={row.getIsSelected()}
      onClick={table.options.meta?.selectionClick.onClick}
      onCheckedChange={value => table.options.meta?.selectionClick.onCheckedChange(table, row, value)}
    />
  ),
};

const actionsColumn: ListColumn<RowData> = {
  id: 'actions',
  enableSorting: false,
  enableHiding: false,
  meta: {label: 'Actions', headClassName: 'text-right w-12', cellClassName: 'text-right'},
  header: () => <span className="sr-only">Actions</span>,
  cell: ({row, table}) => <div className="flex justify-end">{table.options.meta?.rowActions(row.original)}</div>,
};

export function useListTable<T extends {id: string}>({
  name,
  columns,
  rowLabel,
  rowActions,
  defaultView = 'card',
  defaultVisibility = ALL_VISIBLE,
  rows,
  sorting,
  onSortingChange,
  sortRows = false,
  rowSelection,
  onRowSelectionChange,
}: ListTableOptions<T> & {
  rows: T[];
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
  /** Sort the rows here instead of on the server, for a list that is loaded whole. */
  sortRows?: boolean;
  /** Leave both out for a list without checkboxes. */
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
}) {
  const [view, setView] = usePersistentState<DataTableView>(`plunk:${name}:view`, defaultView, isDataTableView);
  const [columnVisibility, setColumnVisibility] = useColumnVisibility(`plunk:${name}:columns`, defaultVisibility);
  const selectionClick = useShiftClickSelection();

  const selectable = onRowSelectionChange !== undefined;
  const allColumns = useMemo(
    () => [...(selectable ? [selectColumn] : []), ...columns, actionsColumn] as ListColumn<T>[],
    [columns, selectable],
  );

  // eslint-disable-next-line react-hooks/incompatible-library -- the app doesn't use the React compiler
  const table = useTable({
    features: listFeatures,
    data: rows,
    columns: allColumns,
    state: {sorting, columnVisibility, rowSelection: rowSelection ?? NO_SELECTION},
    onSortingChange,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange,
    enableRowSelection: selectable,
    enableMultiSort: false,
    manualSorting: !sortRows,
    getRowId: row => row.id,
    meta: {
      rowLabel: row => rowLabel(row as T),
      rowActions: row => rowActions(row as T),
      selectionClick,
    },
  });

  return {table, view, setView};
}
