import type {MfaFactorSummary, MfaStatus} from '@plunk/types';
import {Badge, Button, cn, FormDialog} from '@plunk/ui';
import {Fingerprint, Pencil, Smartphone, Trash2} from 'lucide-react';
import {type ReactNode, useState} from 'react';
import useSWR from 'swr';

import {formatDate, formatRelativeTime} from '../../lib/format';
import {RowMenu, RowMenuItem} from '../data-table/RowMenu';

import {AccountRow} from './AccountSection';
import {
  addableFactors,
  AddFactorForm,
  ConfirmIdentityForm,
  DISABLE,
  REGENERATE,
  removal,
  RenamePasskeyForm,
} from './TwoFactorDialogs';

const TOTAL_RECOVERY_CODES = 10;

const factorName = (factor: MfaFactorSummary) => factor.name ?? 'Authenticator app';

function FactorRow({
  factor,
  onRename,
  onRemove,
}: {
  factor: MfaFactorSummary;
  onRename: () => void;
  onRemove: () => void;
}) {
  const isPasskey = factor.type === 'passkey';
  const Icon = isPasskey ? Fingerprint : Smartphone;

  return (
    <AccountRow
      leading={
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-neutral-700">
          <Icon aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        </div>
      }
      title={factorName(factor)}
      detail={[
        isPasskey && 'Passkey',
        `Added ${formatDate(factor.addedAt)}`,
        factor.lastUsedAt && `Last used ${formatRelativeTime(factor.lastUsedAt)}`,
      ]
        .filter(Boolean)
        .join(' · ')}
      action={
        <RowMenu label={factorName(factor)}>
          {isPasskey && (
            <RowMenuItem icon={Pencil} onSelect={onRename}>
              Rename
            </RowMenuItem>
          )}
          <RowMenuItem icon={Trash2} destructive onSelect={onRemove}>
            Remove
          </RowMenuItem>
        </RowMenu>
      }
    />
  );
}

/**
 * The two-factor rows of the account page's Security section, for password accounts. Shown when
 * the instance offers it, or when the user already has it on (so they can still turn it off after
 * an admin disables the feature).
 */
export function TwoFactorRows({email}: {email: string}) {
  const {data: status, mutate} = useSWR<MfaStatus>('/users/@me/mfa');
  const [dialog, setDialog] = useState<ReactNode>(null);

  if (!status || (!status.available && status.factors.length === 0)) {
    return null;
  }

  const form = {status, email, onClose: () => setDialog(null), onChanged: () => void mutate()};
  const enabled = status.factors.length > 0;
  const remaining = status.recoveryCodesRemaining;
  const lowOnCodes = remaining <= 2;
  const addable = addableFactors(status);
  const add = () => setDialog(<AddFactorForm {...form} />);
  const turnOff = () => setDialog(<ConfirmIdentityForm {...form} action={DISABLE} />);

  return (
    <>
      <AccountRow
        title={
          <span className="flex items-center gap-2">
            Two-factor authentication
            {enabled && <Badge variant="success">On</Badge>}
          </span>
        }
        detail={
          enabled
            ? 'Logging in also asks for one of the methods below.'
            : `Also asks for ${addable.includes('passkey') ? 'a passkey or ' : ''}a code from your phone, so a leaked password alone can’t open your account.`
        }
        action={
          enabled ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={turnOff}
            >
              Turn off
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={add}>
              Set up
            </Button>
          )
        }
      />
      {status.factors.map(factor => (
        <FactorRow
          key={factor.id}
          factor={factor}
          onRename={() => setDialog(<RenamePasskeyForm {...form} factor={factor} />)}
          // Without its last factor 2FA is off, so say that instead
          onRemove={() =>
            status.factors.length === 1
              ? turnOff()
              : setDialog(<ConfirmIdentityForm {...form} action={removal(factor)} />)
          }
        />
      ))}
      {enabled && addable.length > 0 && (
        <AccountRow
          title="Add another method"
          detail={
            {
              'passkey,totp': 'Another passkey, a security key or an authenticator app, in case you lose one.',
              'passkey': 'A passkey on another device or a security key, in case you lose one.',
              'totp': 'An authenticator app, in case you lose your passkey.',
            }[addable.join()]
          }
          action={
            <Button type="button" variant="outline" size="sm" onClick={add}>
              Add
            </Button>
          }
        />
      )}
      {enabled && (
        <AccountRow
          title="Recovery codes"
          detail={
            <span className={cn(lowOnCodes && 'text-amber-700')}>
              {remaining === 0
                ? 'None left. Create new codes so losing a device can’t lock you out.'
                : `${remaining} of ${TOTAL_RECOVERY_CODES} left${lowOnCodes ? '. Create new codes soon.' : ''}`}
            </span>
          }
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDialog(<ConfirmIdentityForm {...form} action={REGENERATE} />)}
            >
              Create new codes
            </Button>
          }
        />
      )}

      <FormDialog open={dialog !== null} onClose={form.onClose}>
        {dialog}
      </FormDialog>
    </>
  );
}
