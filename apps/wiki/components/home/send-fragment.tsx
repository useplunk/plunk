import type {ReactNode} from 'react';

// Same default as lib/remark-replace-env.mjs: the placeholder is rewritten at container startup.
const API_URL = process.env.NEXT_PUBLIC_API_URI || 'https://next-api.useplunk.com';

function Key({children}: {children: ReactNode}) {
  return <span className="text-ink">{children}</span>;
}

function Str({children}: {children: ReactNode}) {
  return <span className="text-graphite">{children}</span>;
}

/**
 * The home page's proof: the one request a reader makes first, and what comes back. Drawn in code
 * as a fragment on a tile, the way the landing site shows product, never as a screenshot.
 */
export function SendFragment() {
  return (
    <figure className="rounded-card bg-tile p-2.5 sm:p-3" aria-label="Sending an email with POST /v1/send">
      <div className="overflow-hidden rounded-xl border border-hairline bg-white dark:bg-fragment shadow-fragment">
        <div className="flex items-center gap-2.5 border-b border-hairline px-4 py-2.5">
          <span className="rounded-md bg-ink px-1.5 py-0.5 font-mono text-[11px] leading-4 font-medium text-white">
            POST
          </span>
          <span className="font-mono text-[13px] text-ink">/v1/send</span>
        </div>
        <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-[1.75] text-slate-text">
          <code>
            curl {API_URL}/v1/send \{'\n'}
            {'  '}-H <Str>&quot;Authorization: Bearer sk_…&quot;</Str> \{'\n'}
            {'  '}-d <Str>&apos;{'{'}</Str>
            {'\n'}
            {'    '}
            <Key>&quot;to&quot;</Key>: <Str>&quot;ada@example.com&quot;</Str>,{'\n'}
            {'    '}
            <Key>&quot;from&quot;</Key>: <Str>&quot;hello@acme.com&quot;</Str>,{'\n'}
            {'    '}
            <Key>&quot;subject&quot;</Key>: <Str>&quot;Welcome to Acme&quot;</Str>,{'\n'}
            {'    '}
            <Key>&quot;body&quot;</Key>: <Str>&quot;&lt;p&gt;Thanks for signing up.&lt;/p&gt;&quot;</Str>
            {'\n'}
            {'  '}
            <Str>{"}'"}</Str>
          </code>
        </pre>
      </div>

      <div className="mt-2.5 overflow-hidden rounded-xl border border-hairline bg-white dark:bg-fragment shadow-fragment sm:mt-3">
        <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-2.5">
          <span className="inline-flex items-center gap-2 font-mono text-[12px] text-ink">
            <span className="size-1.5 rounded-full bg-ok" aria-hidden />
            200 OK
          </span>
          <span className="text-[12px] text-slate-text">Response</span>
        </div>
        <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-[1.75] text-slate-text">
          <code>
            {'{ '}
            <Key>&quot;email&quot;</Key>: <Str>&quot;ac32f08e-…&quot;</Str>, <Key>&quot;status&quot;</Key>:{' '}
            <span className="text-ok">&quot;queued&quot;</span>
            {' }'}
          </code>
        </pre>
      </div>
    </figure>
  );
}
