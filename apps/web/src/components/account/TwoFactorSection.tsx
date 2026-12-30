import type {MfaFactorSummary, MfaStatus} from '@plunk/types';
import {Badge, Button, cn, FormDialog} from '@plunk/ui';
import {Fingerprint, KeyRound, type LucideIcon, Pencil, Plus, Smartphone, Trash2} from 'lucide-react';
import {type ReactNode, useState} from 'react';
import useSWR from 'swr';

import {formatDate, formatRelativeTime} from '../../lib/format';
import {RowMenu, RowMenuItem} from '../data-table/RowMenu';

import {AccountRow, AccountRows, AccountSection} from './AccountSection';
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

function RowIcon({icon: Icon}: {icon: LucideIcon}) {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-neutral-700">
      <Icon aria-hidden className="h-4 w-4" strokeWidth={1.75} />
    </div>
  );
}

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

  return (
    <AccountRow
      leading={<RowIcon icon={isPasskey ? Fingerprint : Smartphone} />}
      title={factorName(factor)}
      detail={`${isPasskey ? 'Passkey · ' : ''}${
        factor.lastUsedAt ? `Last used ${formatRelativeTime(factor.lastUsedAt)}` : `Added ${formatDate(factor.addedAt)}`
      }`}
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
 * Two-factor authentication on the account page, for password accounts. Shown when the instance
 * offers it, or when the user already has it on (so they can still turn it off after an admin
 * disables the feature).
 */
export function TwoFactorSection({email}: {email: string}) {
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
    <AccountSection
      title="Two-factor authentication"
      description="A second step after your password when you log in."
      badge={enabled && <Badge variant="success">On</Badge>}
    >
      <AccountRows>
        {enabled ? (
          <>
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
            <AccountRow
              leading={<RowIcon icon={KeyRound} />}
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
            <li className="flex items-center justify-between gap-3 py-3">
              {addable.length > 0 && (
                <Button type="button" variant="outline" size="sm" onClick={add}>
                  <Plus />
                  Add method
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="ml-auto text-red-600 hover:bg-red-50 hover:text-red-700"
                onClick={turnOff}
              >
                Turn off
              </Button>
            </li>
          </>
        ) : (
          <AccountRow
            title={addable.includes('passkey') ? 'Passkey or authenticator app' : 'Authenticator app'}
            detail="A leaked password alone then can’t open your account."
            action={
              <Button type="button" variant="outline" size="sm" onClick={add}>
                Set up
              </Button>
            }
          />
        )}
      </AccountRows>

      <FormDialog open={dialog !== null} onClose={form.onClose}>
        {dialog}
      </FormDialog>
    </AccountSection>
  );
}
