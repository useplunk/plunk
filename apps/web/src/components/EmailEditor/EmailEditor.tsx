import 'tippy.js/dist/tippy.css';

import {detectEditorCustomHtmlPatterns} from '@plunk/shared';
import {
  Button,
  ConfirmDialog,
  FormDialog,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
} from '@plunk/ui';
import {Color} from '@tiptap/extension-color';
import Placeholder from '@tiptap/extension-placeholder';
import {TextAlign} from '@tiptap/extension-text-align';
import {TextStyle} from '@tiptap/extension-text-style';
import {EditorContent, useEditor} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {AlertTriangle, Code2, Eye} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';

import {useConfig} from '../../lib/hooks/useConfig';
import {useContactFields, useContacts, useSegmentContacts} from '../../lib/hooks/useContacts';
import {customTemplateFields, SYSTEM_FIELDS} from '../../lib/templateFields';

import {EditorStyles} from './EditorStyles';
import {EmailPreview} from './EmailPreview';
import {HtmlEditor} from './HtmlEditor';
import {ImageDialog} from './ImageDialog';
import {LogicMention} from './LogicMention';
import {ResizableImage} from './ResizableImage';
import type {SuggestionMenuOptions} from './suggestionPopup';
import {TemplateIssues} from './TemplateIssues';
import {Toolbar} from './Toolbar';
import {VariableDialog} from './VariableDialog';
import {Variable} from './VariableExtension';
import {variableMention} from './VariableMention';

const PLACEHOLDER = 'Your next email starts here';

const EDITOR_PROPS = {
  attributes: {
    class: 'prose prose-sm max-w-none focus:outline-none min-h-[400px] px-4 py-3 text-neutral-900',
  },
};

function createExtensions(menu: SuggestionMenuOptions) {
  return [
    StarterKit.configure({
      heading: {levels: [1, 2, 3]},
      link: {openOnClick: false, HTMLAttributes: {rel: 'noopener noreferrer'}},
    }),
    TextAlign.configure({
      types: ['heading', 'paragraph'],
      alignments: ['left', 'center', 'right', 'justify'],
    }),
    Color,
    TextStyle,
    ResizableImage,
    Variable,
    variableMention(menu),
    LogicMention.configure(menu),
    Placeholder.configure({placeholder: PLACEHOLDER}),
  ];
}

interface EmailEditorProps {
  value: string;
  onChange: (value: string) => void;
  /** Offer this segment's members to preview the email as, instead of all contacts. */
  segmentId?: string;
}

export function EmailEditor({value, onChange, segmentId}: EmailEditorProps) {
  // Custom HTML would be rewritten by the visual editor, so it opens as code.
  const [mode, setMode] = useState<'visual' | 'html'>(() => (detectEditorCustomHtmlPatterns(value) ? 'html' : 'visual'));
  // What this editor last took in or wrote, to tell a change made outside it from its own.
  const [html, setHtml] = useState(value);
  const [dialog, setDialog] = useState<'variable' | 'image' | 'leaveHtml' | null>(null);
  const [previewContactId, setPreviewContactId] = useState('');
  const [openMenus, setOpenMenus] = useState(0);

  const {fieldDetails} = useContactFields();
  const customFields = customTemplateFields(fieldDetails);
  const {contacts: allContacts} = useContacts({limit: 50});
  const {contacts: segmentContacts} = useSegmentContacts(segmentId);
  const contacts = segmentId ? segmentContacts : allContacts;
  const previewContact = contacts.find(contact => contact.id === previewContactId);

  const {data: config} = useConfig();
  const canUploadImages = Boolean(config?.features.storage.s3Enabled);

  // The extensions are created once, before the fields have loaded.
  const menuFields = useRef(SYSTEM_FIELDS);
  useEffect(() => {
    menuFields.current = [...SYSTEM_FIELDS, ...customFields];
  });

  const write = (next: string) => {
    setHtml(next);
    onChange(next);
  };

  // eslint-disable-next-line react-hooks/refs -- read when a menu opens, not during render
  const [extensions] = useState(() =>
    createExtensions({
      getFields: () => menuFields.current,
      onMenuToggle: open => setOpenMenus(count => count + (open ? 1 : -1)),
    }),
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: mode === 'visual' ? value : '',
    editorProps: EDITOR_PROPS,
    onUpdate: ({editor}) => write(editor.getHTML()),
  });

  // The form was filled in from elsewhere, such as a saved template that has loaded.
  useEffect(() => {
    if (!editor || value === html) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the editor, which changes outside React
    setHtml(value);
    if (detectEditorCustomHtmlPatterns(value)) {
      setMode('html');
    } else if (mode === 'visual') {
      editor.commands.setContent(value, {emitUpdate: false});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new value comes from outside
  }, [value, editor]);

  const showVisual = () => {
    // Writes back what the visual editor made of the HTML
    editor?.commands.setContent(html);
    setMode('visual');
    setDialog(null);
  };

  const insert = (content: string) => {
    editor?.chain().focus().insertContent(content).run();
    setDialog(null);
  };

  const insertImage = (src: string) => {
    editor?.chain().focus().setImage({src}).run();
    setDialog(null);
  };

  return (
    <div className="rounded-lg border border-neutral-200 bg-white">
      <div className="flex flex-col justify-between gap-2 border-b border-neutral-200 bg-neutral-50 p-2 sm:flex-row sm:items-center">
        <div className="flex gap-1">
          <Button
            type="button"
            variant={mode === 'visual' ? 'default' : 'ghost'}
            size="sm"
            aria-label="Visual"
            onClick={() => {
              if (mode === 'visual') return;
              if (detectEditorCustomHtmlPatterns(html)) setDialog('leaveHtml');
              else showVisual();
            }}
          >
            <Eye />
            <span className="hidden sm:inline">Visual</span>
          </Button>
          <Button
            type="button"
            variant={mode === 'html' ? 'default' : 'ghost'}
            size="sm"
            aria-label="HTML"
            onClick={() => setMode('html')}
          >
            <Code2 />
            <span className="hidden sm:inline">HTML</span>
          </Button>
        </div>
        <div className="flex flex-1 items-center gap-2 sm:flex-none">
          <Label htmlFor="preview-contact" className="whitespace-nowrap text-xs text-neutral-600">
            Preview as:
          </Label>
          <Select
            value={previewContact?.id ?? 'none'}
            onValueChange={id => setPreviewContactId(id === 'none' ? '' : id)}
          >
            <SelectTrigger id="preview-contact" className="h-8 w-full text-xs sm:w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">
                <span className="text-neutral-500">No preview</span>
              </SelectItem>
              {contacts.map(contact => (
                <SelectItem key={contact.id} value={contact.id}>
                  {contact.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {openMenus === 0 && <TemplateIssues html={html} fields={fieldDetails} showPosition={mode === 'html'} />}

      {mode === 'visual' ? (
        <>
          {editor && (
            <Toolbar
              editor={editor}
              onInsertVariable={() => setDialog('variable')}
              onInsertImage={() => setDialog('image')}
              canUploadImages={canUploadImages}
            />
          )}
          <div className={cn('always-light max-h-[600px] min-h-[400px] overflow-y-auto bg-white', !previewContact && 'rounded-b-lg')}>
            <EditorContent editor={editor} />
          </div>
        </>
      ) : (
        <div className="max-h-[600px] min-h-[400px] overflow-hidden">
          <HtmlEditor value={html} onChange={write} placeholder={PLACEHOLDER} />
        </div>
      )}

      {previewContact && <EmailPreview html={html} contact={previewContact} />}

      <FormDialog open={dialog === 'variable' || dialog === 'image'} onClose={() => setDialog(null)}>
        {dialog === 'image' ? (
          <ImageDialog onInsert={insertImage} />
        ) : (
          <VariableDialog fields={customFields} onInsert={insert} />
        )}
      </FormDialog>

      <ConfirmDialog
        open={dialog === 'leaveHtml'}
        onOpenChange={open => !open && setDialog(null)}
        onConfirm={showVisual}
        title="Switch to the visual editor?"
        description="The visual editor may strip or rewrite parts of your HTML, such as:"
        details={
          <ul className="list-disc space-y-1 rounded-lg border border-neutral-200 py-2.5 pl-8 pr-3 text-sm text-neutral-600 marker:text-neutral-300">
            <li>Custom HTML elements and attributes</li>
            <li>Inline styles and CSS classes</li>
            <li>Complex table structures</li>
            <li>Custom formatting or layout</li>
          </ul>
        }
        icon={AlertTriangle}
        cancelText="Stay in HTML"
        confirmText="Switch anyway"
        variant="destructive"
      />

      <EditorStyles />
    </div>
  );
}
