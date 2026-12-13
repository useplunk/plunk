import {Button, cn, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@plunk/ui';
import {type LucideIcon, MoreHorizontal} from 'lucide-react';
import type {ReactNode} from 'react';

/** The "…" menu that holds everything a list row can do. */
export function RowMenu({label, children}: {label: string; children: ReactNode}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Actions for ${label}`} title="Actions">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {/* Fragments here and below: Radix resolves another @types/react, whose ReactNode ours doesn't fit. */}
        <>{children}</>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function RowMenuItem({
  icon: Icon,
  onSelect,
  destructive = false,
  children,
}: {
  icon: LucideIcon;
  onSelect: () => void;
  destructive?: boolean;
  children: ReactNode;
}) {
  return (
    <DropdownMenuItem
      className={cn('gap-2 cursor-pointer', destructive && 'text-red-600 focus:text-red-600')}
      onSelect={onSelect}
    >
      <Icon className="h-4 w-4" />
      <>{children}</>
    </DropdownMenuItem>
  );
}
