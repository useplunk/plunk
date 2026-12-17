import {useMemo} from 'react';
import {
  Alert,
  AlertDescription,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@plunk/ui';
import {AlertCircle} from 'lucide-react';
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
}

export function EmailDomainInput({value, onChange, id, placeholder, required, label}: EmailDomainInputProps) {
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
      {noDomains ? (
        <>
          <Alert variant="destructive" className="mt-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <p className="font-medium text-sm">No verified domains</p>
              <p className="text-xs mt-1">
                Please add and verify a domain in{' '}
                <Link href="/settings?tab=domains" className="underline hover:text-red-800">
                  Settings → Domains
                </Link>{' '}
                before creating templates.
              </p>
            </AlertDescription>
          </Alert>
          <Input
            id={id}
            type="email"
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder || 'email@example.com'}
            required={required}
            className="mt-2"
          />
        </>
      ) : (
        <div className="flex items-center gap-2">
          <Input
            id={id}
            type="text"
            value={isLoading ? '' : localPart}
            onChange={handleLocalPartChange}
            placeholder={isLoading ? 'Loading…' : placeholder || 'hello'}
            disabled={isLoading}
            required={required}
            className="flex-1"
          />
          {!isLoading && (
            <>
              <span className="text-neutral-500">@</span>
              <Select value={displayDomain} onValueChange={handleDomainChange} required={required}>
                <SelectTrigger className="w-[200px] shrink-0">
                  <SelectValue />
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
    </div>
  );
}
