import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@plunk/ui';
import type {RowData} from '@tanstack/react-table';
import {ChevronDown, Columns3} from 'lucide-react';

import type {ListTable} from './listFeatures';

/** The "Columns" menu. Columns with `enableHiding: false` are listed but stay on. */
export function DataTableViewOptions<TData extends RowData>({table}: {table: ListTable<TData>}) {
  const columns = table.getAllLeafColumns();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Toggle column visibility"
          title="Columns"
          className="gap-1.5"
        >
          <Columns3 className="text-neutral-500" />
          <span className="hidden sm:inline">Columns</span>
          <ChevronDown className="text-neutral-400" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {columns.map(column => {
          const id = column.id;
          const locked = !column.getCanHide();
          const {header, meta} = column.columnDef;
          const label = meta?.label ?? (typeof header === 'string' ? header : id);
          return (
            <DropdownMenuCheckboxItem
              key={id}
              checked={locked ? true : column.getIsVisible()}
              disabled={locked}
              onCheckedChange={value => {
                if (locked) return;
                column.toggleVisibility(!!value);
              }}
              onSelect={e => e.preventDefault()}
              className="capitalize"
            >
              {label}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
