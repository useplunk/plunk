import {AlertTriangle} from 'lucide-react';

import type {ContactField} from '../../lib/hooks/useContacts';
import {useTemplateFieldWarnings, useTemplateValidation} from '../../lib/hooks/useTemplateValidation';

/**
 * What is wrong with the template, while it is being written: the syntax error that would make
 * saving fail, or else the field references that parse but resolve to nothing.
 */
export function TemplateIssues({
  html,
  fields,
  showPosition,
}: {
  html: string;
  fields: ContactField[];
  /** Line numbers only exist in the HTML editor's gutter. */
  showPosition: boolean;
}) {
  const syntaxIssue = useTemplateValidation(html);
  const fieldWarnings = useTemplateFieldWarnings(html, fields);

  if (syntaxIssue) {
    return (
      <div className="flex items-start gap-2 border-t border-red-200 bg-red-50 px-4 py-2.5">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-red-800">{syntaxIssue.message}</p>
          {syntaxIssue.excerpt && (
            <code className="block truncate rounded border border-red-200 bg-white px-1.5 py-0.5 font-mono text-xs text-red-900">
              {syntaxIssue.excerpt}
            </code>
          )}
          <p className="text-[11px] text-red-700">
            {showPosition && syntaxIssue.line !== undefined
              ? `Line ${syntaxIssue.line}, column ${syntaxIssue.column} — saving will fail until this is fixed.`
              : 'Saving will fail until this is fixed.'}
          </p>
        </div>
      </div>
    );
  }

  if (fieldWarnings.length === 0) return null;

  return (
    <div className="flex items-start gap-2 border-t border-amber-200 bg-amber-50 px-4 py-2.5">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
      <div className="min-w-0 space-y-1">
        {fieldWarnings.map(warning => (
          <p key={warning.field} className="text-xs text-amber-900">
            {warning.message}
          </p>
        ))}
        <p className="text-[11px] text-amber-700">This still sends. Nothing here blocks saving.</p>
      </div>
    </div>
  );
}
