import type {Domain} from '@plunk/db';
import {ConfirmDialog} from '@plunk/ui';
import {toast} from 'sonner';

import {errorText, network} from '../../lib/network';

export function DeleteDomainDialog({
  domain,
  onClose,
  onDeleted,
}: {
  /** The domain to delete; the dialog is open while there is one. */
  domain: Domain | null;
  onClose: () => void;
  onDeleted: () => Promise<unknown>;
}) {
  const handleDelete = async () => {
    if (!domain) return;
    try {
      await network.fetch('DELETE', `/domains/${domain.id}`);
      await onDeleted();
      toast.success(`${domain.domain} deleted`);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t delete the domain. Try again.'));
    }
  };

  return (
    <ConfirmDialog
      open={domain !== null}
      onOpenChange={open => !open && onClose()}
      onConfirm={handleDelete}
      title={`Delete ${domain?.domain}?`}
      description="You'll stop being able to send from this address until you add and verify it again."
      confirmText="Delete domain"
      loadingText="Deleting…"
      variant="destructive"
    />
  );
}
