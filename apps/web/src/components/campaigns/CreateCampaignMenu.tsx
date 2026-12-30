import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemWithDescription,
  DropdownMenuTrigger,
} from '@plunk/ui';
import {ChevronDown, FileText, type LucideIcon, Megaphone, Plus, RefreshCw} from 'lucide-react';
import {useRouter} from 'next/router';

import type {CampaignSourceKind} from '../../lib/campaignSource';

const CHOICES: {source: CampaignSourceKind | null; icon: LucideIcon; title: string; description: string}[] = [
  {source: null, icon: Megaphone, title: 'Empty campaign', description: 'Start from scratch with a blank canvas'},
  {
    source: 'template',
    icon: FileText,
    title: 'From template',
    description: 'Use an existing template as a starting point',
  },
  {
    source: 'campaign',
    icon: RefreshCw,
    title: 'From previous campaign',
    description: 'Copy content and settings from an existing campaign',
  },
];

/** "Create campaign", with what to start it from. */
export function CreateCampaignMenu({
  onStartFrom,
  className,
}: {
  onStartFrom: (source: CampaignSourceKind) => void;
  className?: string;
}) {
  const router = useRouter();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className={className}>
          <Plus />
          Create campaign
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        {CHOICES.map(({source, ...item}) => (
          <DropdownMenuItemWithDescription
            key={item.title}
            {...item}
            onSelect={() => (source ? onStartFrom(source) : void router.push('/campaigns/create'))}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
