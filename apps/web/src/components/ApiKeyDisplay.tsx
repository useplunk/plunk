import {Check, Copy, Eye, EyeOff} from 'lucide-react';
import {useState} from 'react';
import {Button} from '@plunk/ui';

import {useCopy} from '../lib/hooks/useCopy';

import {CopiedSwap} from './CopiedSwap';

interface ApiKeyDisplayProps {
  label: string;
  value: string;
  description?: string;
  isSecret?: boolean;
}

export function ApiKeyDisplay({
  label,
  value,
  description,
  isSecret = false,
}: ApiKeyDisplayProps) {
  const [showKey, setShowKey] = useState(!isSecret);
  const {copied, copy} = useCopy();

  const displayValue = showKey ? value : '•'.repeat(48);

  return (
    <div>
      <label className="text-sm font-medium text-neutral-700 block mb-2">{label}</label>
      <div className="flex items-center gap-2">
        <code className="flex-1 px-3 py-2 bg-neutral-50 rounded-lg text-xs font-mono text-neutral-900 border border-neutral-200 truncate">
          {displayValue}
        </code>
        <div className="flex items-center gap-1">
          {isSecret && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setShowKey(!showKey)}
              title={showKey ? 'Hide key' : 'Show key'}
              className="h-9 w-9"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => void copy(value)}
            title="Copy to clipboard"
            className="h-9 w-9 overflow-hidden"
          >
            <CopiedSwap
              copied={copied}
              idle={<Copy className="h-4 w-4" />}
              done={<Check className="h-4 w-4 text-green-600" />}
            />
          </Button>
        </div>
      </div>
      {description && <p className="text-xs text-neutral-500 mt-1">{description}</p>}
    </div>
  );
}
