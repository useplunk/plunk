import {cn, Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@plunk/ui';
import {flexRender, type RowData, type TableFeatures} from '@tanstack/react-table';
import type {ReactNode} from 'react';

import type {ShiftClickHandlers} from '../../lib/hooks/useShiftClickSelection';

import {DataTableColumnHeader} from './DataTableColumnHeader';
import type {ListTable} from './listFeatures';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- has to match the library's declaration
  interface ColumnMeta<TFeatures extends TableFeatures, TData extends RowData, TValue> {
    /** Name in the Columns menu, for a column whose header isn't plain text. */
    label?: string;
    align?: 'right';
    headClassName?: string;
    cellClassName?: string;
  }

  // Set by useListTable, for the select and actions columns it adds to every list.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- has to match the library's declaration
  interface TableMeta<TFeatures extends TableFeatures, TData extends RowData> {
    rowLabel: (row: TData) => string;
    rowActions: (row: TData) => ReactNode;
    selectionClick: ShiftClickHandlers;
  }
}

/** A tanstack table drawn with Plunk's table primitives. Its state belongs to the caller. */
export function DataTable<TData extends RowData>({table}: {table: ListTable<TData>}) {
  const rows = table.getRowModel().rows;

  return (
    <Table>
      <TableHeader className="bg-neutral-50">
        {table.getHeaderGroups().map(headerGroup => (
          <TableRow key={headerGroup.id} className="hover:bg-transparent">
            {headerGroup.headers.map(header => {
              const {header: content, meta} = header.column.columnDef;
              const sorted = header.column.getIsSorted();
              return (
                <TableHead
                  key={header.id}
                  aria-sort={
                    sorted === 'asc'
                      ? 'ascending'
                      : sorted === 'desc'
                        ? 'descending'
                        : header.column.getCanSort()
                          ? 'none'
                          : undefined
                  }
                  className={cn(
                    'text-xs font-medium uppercase tracking-wider text-neutral-500',
                    meta?.align === 'right' && 'text-right',
                    meta?.headClassName,
                  )}
                >
                  {typeof content === 'string' ? (
                    <DataTableColumnHeader column={header.column} align={meta?.align}>
                      {content}
                    </DataTableColumnHeader>
                  ) : (
                    flexRender(content, header.getContext())
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {rows.map(row => (
          <TableRow key={row.id} data-state={row.getIsSelected() ? 'selected' : undefined}>
            {row.getVisibleCells().map(cell => {
              const {meta} = cell.column.columnDef;
              return (
                <TableCell key={cell.id} className={cn(meta?.align === 'right' && 'text-right', meta?.cellClassName)}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              );
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
