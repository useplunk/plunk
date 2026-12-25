import {useMemo} from 'react';
import {
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import {TriangleAlert} from 'lucide-react';
import Link from 'next/link';
import {useDomains} from '../lib/hooks/useDomains';
import {useActiveProject} from '../lib/contexts/ActiveProjectProvider';

interface EmailDomainInputProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  required?: boolean;
  label?: string;
  /** The address is one we send from, so nothing can be saved until its domain is verified. */
  isSender?: boolean;
}

export function EmailDomainInput({value, onChange, id, placeholder, required, label, isSender}: EmailDomainInputProps) {
  const {activeProject} = useActiveProject();
  const {domains, isLoading} = useDomains(activeProject?.id);

  const verifiedDomains = useMemo(() => domains?.filter(d => d.verified) || [], [domains]);

  const [localPart = '', domain = ''] = value.split('@');
  const displayDomain = domain || (verifiedDomains[0]?.domain ?? '');
  const noDomains = !isLoading && verifiedDomains.length === 0;

  const handleLocalPartChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newLocal = e.target.value;
    if (newLocal && displayDomain) {
      onChange(`${newLocal}@${displayDomain}`);
    } else {
      onChange(newLocal);
    }
  };

  const handleDomainChange = (newDomain: string) => {
    // Without a local part there is no address yet to change
    if (localPart) onChange(`${localPart}@${newDomain}`);
  };

  return (
    <div>
      {label && (
        <Label htmlFor={id}>
          {label}
          {required && <span className="text-red-500"> *</span>}
        </Label>
      )}
      {noDomains && !isSender ? (
        <Input
          id={id}
          type="email"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="hello@example.com"
          required={required}
        />
      ) : (
        <div className="flex items-center gap-2">
          <Input
            id={id}
            type="text"
            value={isLoading ? '' : localPart}
            onChange={handleLocalPartChange}
            placeholder={isLoading ? 'Loading…' : placeholder || 'hello'}
            disabled={isLoading || noDomains}
            required={required}
            className="flex-1"
          />
          {!isLoading && (
            <>
              <span className="text-neutral-500">@</span>
              <Select
                value={noDomains ? '' : displayDomain}
                onValueChange={handleDomainChange}
                disabled={noDomains}
                required={required}
              >
                <SelectTrigger className="w-[200px] shrink-0">
                  <SelectValue placeholder={domain || 'No verified domain'} />
                </SelectTrigger>
                <SelectContent>
                  {verifiedDomains.map(domain => (
                    <SelectItem key={domain.id} value={domain.domain}>
                      {domain.domain}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      )}
      {noDomains && isSender && (
        <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-700">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
          <span>
            {/* A new tab, because the create pages would lose what was typed. */}
            <Link href="/settings?tab=domains" target="_blank" className="font-medium underline underline-offset-2">
              Verify a domain
            </Link>{' '}
            to choose a sender.
          </span>
        </p>
      )}
    </div>
  );
}
