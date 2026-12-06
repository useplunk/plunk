import {ArrowUpRight} from 'lucide-react';

import {DISCORD_URL, WEBSITE_URL} from '@/lib/layout.shared';

const links = [
  {label: 'useplunk.com', href: WEBSITE_URL},
  {label: 'Discord', href: DISCORD_URL},
];

export function SidebarFooter() {
  return (
    <div className="flex items-center gap-4 border-t border-hairline px-4 py-3">
      {links.map(link => (
        <a
          key={link.href}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[13px] font-medium text-slate-text transition-colors hover:text-ink"
        >
          {link.label}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      ))}
    </div>
  );
}
