import {
  type ColumnDef,
  columnVisibilityFeature,
  createSortedRowModel,
  type RowData,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_datetime,
  sortFn_text,
  type Table,
  tableFeatures,
} from '@tanstack/react-table';

/** The parts of the table library our lists use. A sort function is picked by the type of a column's values. */
export const listFeatures = tableFeatures({
  columnVisibilityFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {alphanumeric: sortFn_alphanumeric, datetime: sortFn_datetime, text: sortFn_text},
});

export type ListFeatures = typeof listFeatures;
export type ListTable<T extends RowData> = Table<ListFeatures, T>;
export type ListColumn<T extends RowData> = ColumnDef<ListFeatures, T, unknown>;
