import {Tabs, TabsContent, TabsList, TabsTrigger} from '@plunk/ui';
import {Check, Copy} from 'lucide-react';
import {useState} from 'react';

import {useCopy} from '../../lib/hooks/useCopy';
import {CopiedSwap} from '../CopiedSwap';

export interface CodeSnippet {
  id: string;
  label: string;
  code: string;
}

export function CodeTabs({snippets}: {snippets: CodeSnippet[]}) {
  const [active, setActive] = useState(snippets[0]?.id ?? '');
  const {copied, copy} = useCopy();

  const activeSnippet = snippets.find(s => s.id === active) ?? snippets[0];

  return (
    <Tabs
      value={active}
      onValueChange={setActive}
      className="w-full overflow-hidden rounded-lg border border-neutral-200"
    >
      <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-3 py-2">
        <TabsList className="bg-transparent p-0 h-auto gap-1">
          {snippets.map(s => (
            <TabsTrigger
              key={s.id}
              value={s.id}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-neutral-500 data-[state=active]:bg-neutral-100 data-[state=active]:text-neutral-900 data-[state=active]:shadow-none"
            >
              {s.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <button
          type="button"
          onClick={() => activeSnippet && void copy(activeSnippet.code)}
          className="relative flex h-7 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:border-neutral-300 transition-colors overflow-hidden"
          aria-label={`Copy ${activeSnippet?.label ?? ''} snippet`}
        >
          <CopiedSwap
            copied={copied}
            idle={
              <span className="flex items-center gap-1.5">
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </span>
            }
            done={
              <span className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-green-600" />
                <span className="hidden text-green-600 sm:inline">Copied</span>
              </span>
            }
          />
        </button>
      </div>

      {snippets.map(s => (
        <TabsContent key={s.id} value={s.id} className="mt-0">
          <pre className="m-0 overflow-x-auto bg-neutral-50 px-4 py-4 text-xs leading-relaxed text-neutral-900 font-mono">
            <code>{s.code}</code>
          </pre>
        </TabsContent>
      ))}
    </Tabs>
  );
}
