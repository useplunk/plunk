import {useState} from 'react';
import type {FormEvent} from 'react';
import type {IpAllowlistEntry} from '@plunk/db';
import {IpAllowlistSchemas} from '@plunk/shared';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  IconSpinner,
  Input,
  Label,
  Switch,
} from '@plunk/ui';
import {AlertTriangle, Network, Plus, ShieldCheck, Trash2} from 'lucide-react';

import {network} from '../lib/network';
import {useIpAllowlist} from '../lib/hooks/useIpAllowlist';
import {StatusMessage} from './StatusMessage';

interface IpWhitelistingSettingsProps {
  projectId: string;
  canManage: boolean;
}

export function IpWhitelistingSettings({projectId, canManage}: IpWhitelistingSettingsProps) {
  const {settings, error, isLoading, mutate} = useIpAllowlist(projectId);

  const [cidr, setCidr] = useState('');
  const [description, setDescription] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [entryToRemove, setEntryToRemove] = useState<IpAllowlistEntry | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const entries = settings?.entries ?? [];
  const enabled = settings?.enabled ?? false;

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSuccessMessage(null);
    setErrorMessage(null);

    const result = IpAllowlistSchemas.create.safeParse({projectId, cidr, description});

    if (!result.success) {
      setErrorMessage(result.error.issues[0]?.message ?? 'Enter a valid IP address or CIDR range');
      return;
    }

    setIsAdding(true);

    try {
      await network.fetch<IpAllowlistEntry, typeof IpAllowlistSchemas.create>('POST', '/ip-allowlist', result.data);
      setCidr('');
      setDescription('');
      await mutate();
      setSuccessMessage(
        enabled
          ? 'IP address added and allowed immediately.'
          : 'IP address added. Turn on IP whitelisting when you are ready to enforce it.',
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not add that IP address');
    } finally {
      setIsAdding(false);
    }
  };

  const handleToggle = async (next: boolean) => {
    setSuccessMessage(null);
    setErrorMessage(null);

    if (next && entries.length === 0) {
      setErrorMessage('Add at least one IP address or CIDR range before turning on IP whitelisting');
      return;
    }

    setIsToggling(true);

    try {
      await network.fetch<{enabled: boolean}, typeof IpAllowlistSchemas.update>(
        'PATCH',
        `/ip-allowlist/project/${projectId}`,
        {enabled: next},
      );
      await mutate();
      setSuccessMessage(
        next
          ? 'IP whitelisting is on. Secret API keys and SMTP credentials now only work from the listed addresses.'
          : 'IP whitelisting is off. Secret API keys and SMTP credentials work from any IP address.',
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not update IP whitelisting');
    } finally {
      setIsToggling(false);
    }
  };

  const handleRemove = async () => {
    if (!entryToRemove) {
      return;
    }

    setSuccessMessage(null);
    setErrorMessage(null);
    setIsRemoving(true);

    try {
      await network.fetch('DELETE', `/ip-allowlist/${entryToRemove.id}`);
      setEntryToRemove(null);
      await mutate();
      setSuccessMessage('IP address removed.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not remove that IP address');
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <CardTitle>IP whitelisting</CardTitle>
              <CardDescription>
                Restrict secret API keys and SMTP credentials to the networks you trust. Dashboard sign-in and public
                keys are never restricted, so you can always get back in to fix a mistake.
              </CardDescription>
            </div>
            {canManage && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-neutral-600">{enabled ? 'Enforced' : 'Off'}</span>
                <Switch
                  checked={enabled}
                  disabled={isLoading || isToggling || !settings}
                  onCheckedChange={handleToggle}
                  aria-label="Enforce IP whitelisting"
                />
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <StatusMessage success={successMessage} error={errorMessage} />

          {error && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Could not load IP whitelisting</AlertTitle>
              <AlertDescription>{error.message}</AlertDescription>
            </Alert>
          )}

          {!canManage && (
            <Alert>
              <ShieldCheck className="h-4 w-4" />
              <AlertTitle>Admins only</AlertTitle>
              <AlertDescription>
                You can view the allowlist, but only a project admin or owner can change it.
              </AlertDescription>
            </Alert>
          )}

          {enabled && (
            <Alert variant="warning">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Enforcement is on</AlertTitle>
              <AlertDescription>
                Requests using this project&apos;s secret API key or SMTP credentials from any IP not listed below are
                rejected with a 403 response. Remove the last entry only after turning enforcement off.
              </AlertDescription>
            </Alert>
          )}

          {canManage && (
            <form onSubmit={handleAdd} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="ip-allowlist-cidr">IP address or CIDR range</Label>
                <Input
                  id="ip-allowlist-cidr"
                  value={cidr}
                  onChange={event => setCidr(event.target.value)}
                  placeholder="203.0.113.10 or 198.51.100.0/24"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isAdding}
                />
              </div>
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="ip-allowlist-description">
                  Description <span className="font-normal text-neutral-500">(optional)</span>
                </Label>
                <Input
                  id="ip-allowlist-description"
                  value={description}
                  onChange={event => setDescription(event.target.value)}
                  placeholder="Office network"
                  maxLength={200}
                  disabled={isAdding}
                />
              </div>
              <Button type="submit" disabled={isAdding || !cidr.trim()}>
                {isAdding ? <IconSpinner size="sm" /> : <Plus className="h-4 w-4" />}
                Add
              </Button>
            </form>
          )}

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-medium text-neutral-900">Allowed addresses</h3>
              <span className="text-xs text-neutral-500">
                {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-10">
                <IconSpinner />
              </div>
            ) : entries.length === 0 ? (
              <EmptyState
                icon={Network}
                title="No addresses yet"
                description="Add the IP addresses or CIDR ranges that should be allowed to use this project's secret API key and SMTP credentials."
              />
            ) : (
              <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
                {entries.map(entry => (
                  <li key={entry.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="min-w-0 space-y-1">
                      <Badge variant="neutral" className="font-mono text-xs">
                        {entry.cidr}
                      </Badge>
                      {entry.description && <p className="truncate text-sm text-neutral-700">{entry.description}</p>}
                      <p className="text-xs text-neutral-500">Added {new Date(entry.createdAt).toLocaleDateString()}</p>
                    </div>
                    {canManage && (
                      <Button
                        type="button"
                        variant="destructiveGhost"
                        size="icon"
                        onClick={() => setEntryToRemove(entry)}
                        aria-label={`Remove ${entry.cidr}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="text-xs text-neutral-500">
            Applies to secret keys (sk_*) and the SMTP relay. Public keys (pk_*) used by browser tracking are not
            restricted. IPv4 and IPv6 addresses are supported.
          </p>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={!!entryToRemove}
        onOpenChange={open => {
          if (!open) {
            setEntryToRemove(null);
          }
        }}
        onConfirm={handleRemove}
        title="Remove IP address?"
        description={
          entryToRemove
            ? `Requests using this project's secret API key or SMTP credentials from ${entryToRemove.cidr} will be rejected while IP whitelisting is on.`
            : ''
        }
        confirmText="Remove"
        loadingText="Removing…"
        variant="destructive"
        status={isRemoving ? 'loading' : 'idle'}
      />
    </div>
  );
}
