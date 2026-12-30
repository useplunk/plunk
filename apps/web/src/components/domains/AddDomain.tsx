import type {Domain} from '@plunk/db';
import {DomainSchemas} from '@plunk/shared';
import {Input} from '@plunk/ui';
import {useState} from 'react';
import {toast} from 'sonner';

import {network} from '../../lib/network';
import {invalidFieldClass} from '../FieldMessage';
import {useRequest} from '../useRequest';

/** The form that adds a sending domain, wherever it is shown. `onAdded` runs before the form is done. */
export function useAddDomain(projectId: string, onAdded: () => Promise<unknown>) {
  const request = useRequest();
  const [domain, setDomain] = useState('');
  const [isInvalid, setIsInvalid] = useState(false);

  const add = async () => {
    const values = DomainSchemas.create.safeParse({projectId, domain});
    setIsInvalid(!values.success);
    if (!values.success) return;

    await request.send(async () => {
      await network.fetch<Domain, typeof DomainSchemas.create>('POST', '/domains', values.data);
      await onAdded();
      toast.success(`${values.data.domain} added. Add its DNS records to verify it.`);
    }, 'Couldn’t add the domain. Check the spelling and try again.');
  };

  return {
    domain,
    change: (value: string) => {
      setDomain(value);
      setIsInvalid(false);
      request.clearError();
    },
    add,
    isBusy: request.isBusy,
    error: isInvalid ? 'Enter a domain, like example.com.' : request.error,
  };
}

export function DomainInput({
  id,
  form,
  autoFocus,
}: {
  id: string;
  form: ReturnType<typeof useAddDomain>;
  autoFocus?: boolean;
}) {
  return (
    <Input
      id={id}
      autoFocus={autoFocus}
      placeholder="example.com"
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      value={form.domain}
      onChange={e => form.change(e.target.value)}
      aria-invalid={!!form.error}
      className={invalidFieldClass}
    />
  );
}
