import {Mention} from '@tiptap/extension-mention';
import type {Editor, Range} from '@tiptap/core';

import type {ContactField} from '../../lib/hooks/useContacts';
import {
  createSuggestionRenderer,
  isUnfinishedTag,
  SuggestionMenu,
  type SuggestionMenuOptions,
  type SuggestionRow,
} from './suggestionPopup';

interface VariableRow extends SuggestionRow {
  /** Named `id` to satisfy Mention's node-attribute shape for the command callback. */
  id: string;
}

const TYPE_LABELS: Record<ContactField['type'], string> = {
  string: 'text',
  number: 'number',
  boolean: 'true/false',
  date: 'date',
};

/**
 * Describe a field in the terms that decide whether a template works.
 *
 * Coverage is the number that matters: a `{{plan}}` that only 4% of contacts carry
 * renders blank for everyone else, and otherwise the only way to find that out is
 * sending the campaign.
 */
function describe(field: ContactField): string | undefined {
  const type = TYPE_LABELS[field.type] ?? 'text';
  return field.coverage !== null && field.coverage < 100
    ? `${type} · ${Math.round(field.coverage)}% of contacts`
    : type;
}

function variableItems(query: string, fields: ContactField[]): VariableRow[] {
  const lowerQuery = query.toLowerCase();
  const matches = lowerQuery ? fields.filter(field => field.field.toLowerCase().includes(lowerQuery)) : fields;

  return matches.slice(0, 10).map(field => ({
    id: field.field,
    label: field.field,
    syntax: `{{${field.field}}}`,
    meta: describe(field),
  }));
}

/** Offers the project's fields when the author types `{{`. */
export const variableMention = ({getFields, onMenuToggle}: SuggestionMenuOptions) =>
  Mention.configure({
    HTMLAttributes: {
      class: 'variable-mention',
    },
    renderLabel({node}) {
      return `{{${node.attrs.id}}}`;
    },
    suggestion: {
      char: '{{',
      allow: isUnfinishedTag,

      items: ({query}: {query: string}) => variableItems(query, getFields()),

      command: ({editor, range, props}: {editor: Editor; range: Range; props: {id: string | null}}) => {
        if (!props?.id) {
          return;
        }

        editor.chain().focus().deleteRange(range).insertContent(`{{${props.id}}}`).run();
      },

      render: createSuggestionRenderer(
        props => new SuggestionMenu<VariableRow>(props, 'No matching field'),
        onMenuToggle,
      ),
    },
  });
