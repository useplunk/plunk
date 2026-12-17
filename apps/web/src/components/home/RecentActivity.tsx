import type {Activity, CursorPaginatedResponse} from '@plunk/types';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
  EmptyState,
  Skeleton,
  transitionBase,
  transitionFast,
} from '@plunk/ui';
import {AnimatePresence, motion} from 'framer-motion';
import {Inbox} from 'lucide-react';
import Link from 'next/link';
import type {Ref} from 'react';
import useSWR from 'swr';

import {formatRelativeTime} from '../../lib/format';
import {getActivityDisplay} from '../activity/activityDisplay';

const SHOWN = 10;

/** The latest activity, kept current while the page is open. */
export function RecentActivity() {
  const {data} = useSWR<CursorPaginatedResponse<Activity>>(`/activity?limit=${SHOWN}`, {
    refreshInterval: 60_000,
    revalidateOnFocus: false,
    dedupingInterval: 30_000,
  });

  return (
    <Card className="flex flex-col h-full">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Live feed of what’s happening across your project</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/activity">View all</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 overflow-y-auto">
        {!data ? (
          <div className="space-y-2">
            {Array.from({length: SHOWN}, (_, i) => (
              <div key={i} className="flex items-center gap-3 px-2 py-2">
                <Skeleton className="h-8 w-8 rounded-md" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-2/5" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
                <Skeleton className="h-3 w-12" />
              </div>
            ))}
          </div>
        ) : data.data.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="Nothing has happened yet"
            description="Send your first email or trigger an event and you’ll see it land here in real time."
          />
        ) : (
          <div className="relative space-y-0.5">
            <AnimatePresence initial={false} mode="popLayout">
              {data.data.map(activity => (
                <Row key={activity.id} activity={activity} />
              ))}
            </AnimatePresence>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// `ref` lets AnimatePresence's popLayout lift an exiting row out of the flow.
function Row({activity, ref}: {activity: Activity; ref?: Ref<HTMLDivElement>}) {
  const {icon: Icon, tile, title, badge} = getActivityDisplay(activity);

  return (
    <motion.div
      ref={ref}
      layout
      initial={{opacity: 0, y: -8}}
      animate={{opacity: 1, y: 0}}
      exit={{opacity: 0, transition: transitionFast}}
      transition={{...transitionBase, duration: 0.3}}
      className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-neutral-50"
    >
      <div className={cn('flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md', tile)}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="truncate text-sm font-medium text-neutral-900">{title}</p>
          <span className="flex-shrink-0 text-[11px] text-neutral-400">{badge.label}</span>
        </div>
        {activity.contactEmail && <p className="truncate text-xs text-neutral-500">{activity.contactEmail}</p>}
      </div>
      <span className="flex-shrink-0 tabular-nums text-xs text-neutral-400">
        {formatRelativeTime(activity.timestamp)}
      </span>
    </motion.div>
  );
}
