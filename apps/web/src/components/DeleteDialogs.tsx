import type {TemplateSchemas} from '@plunk/shared';
import {ConfirmDialog} from '@plunk/ui';
import {useState} from 'react';
import {toast} from 'sonner';

import {pluralize} from '../lib/format';
import {errorText, network} from '../lib/network';

type Kind = 'campaign' | 'contact' | 'segment' | 'template' | 'workflow';

/** What goes, and what doesn't, when one is deleted. */
const CONSEQUENCES: Record<Kind, string> = {
  campaign: 'The draft and its content are gone for good.',
  contact: "Their events and email history are deleted too. This can't be undone.",
  segment: 'The contacts in it are kept. Only the segment is deleted.',
  template: "Campaigns already sent with it are unaffected. This can't be undone.",
  workflow: "Its steps and execution history are deleted too. This can't be undone.",
};

/** The kinds that can be deleted in bulk. The API deletes all of them or none. */
const BULK_CONSEQUENCES = {
  campaign:
    'Only drafts can be deleted. If your selection includes a sent or scheduled campaign, nothing will be deleted.',
  template:
    "Campaigns already sent with them are unaffected, and this can't be undone. A template used by a workflow step can't be deleted — if your selection includes one, nothing will be deleted.",
  workflow:
    "Their steps and execution history go too, and this can't be undone. A workflow with active executions can't be deleted — if your selection includes one, nothing will be deleted.",
};

/** Confirms and deletes one item. */
export function DeleteDialog({
  kind,
  item,
  onClose,
  onDeleted,
}: {
  kind: Kind;
  /** What to delete; the dialog is open while this is set. `label` is how the user knows it. */
  item: {id: string; label: string} | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  // Keeps the name in the title while the dialog fades out.
  const [shown, setShown] = useState(item);
  if (item && item !== shown) setShown(item);

  const handleDelete = async () => {
    if (!item) return;
    try {
      await network.fetch('DELETE', `/${kind}s/${item.id}`);
      toast.success(`${kind[0]!.toUpperCase()}${kind.slice(1)} deleted`);
      onDeleted();
    } catch (error) {
      toast.error(errorText(error, `Couldn’t delete the ${kind}. Try again.`));
    }
  };

  return (
    <ConfirmDialog
      open={item !== null}
      onOpenChange={open => !open && onClose()}
      onConfirm={handleDelete}
      title={`Delete ${shown?.label}?`}
      description={CONSEQUENCES[kind]}
      confirmText={`Delete ${kind}`}
      variant="destructive"
    />
  );
}

/** Confirms and deletes the selected items of a list. */
export function BulkDeleteDialog({
  kind,
  ids,
  open,
  onOpenChange,
  onDeleted,
}: {
  kind: keyof typeof BULK_CONSEQUENCES;
  ids: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const handleDelete = async () => {
    try {
      const {deleted} = await network.fetch<{deleted: number}, typeof TemplateSchemas.bulkUpdate>(
        'POST',
        `/${kind}s/bulk-update`,
        {
          ids,
          delete: true,
        },
      );
      toast.success(`${pluralize(deleted, kind)} deleted`);
      onDeleted();
    } catch (error) {
      toast.error(errorText(error, `Couldn’t delete those ${kind}s. Try again.`));
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      onConfirm={handleDelete}
      title={`Delete ${pluralize(ids.length, kind)}?`}
      description={BULK_CONSEQUENCES[kind]}
      confirmText={`Delete ${kind}s`}
      variant="destructive"
    />
  );
}
