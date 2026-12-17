import {Button, Input, Popover, PopoverContent, PopoverTrigger} from '@plunk/ui';
import {type Editor, useEditorState} from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Image,
  Italic,
  Link,
  List,
  ListOrdered,
  type LucideIcon,
  Palette,
  Quote,
  Redo,
  Strikethrough,
  Undo,
  Variable,
} from 'lucide-react';
import {type ComponentProps, type FormEvent, useState} from 'react';

interface Command {
  label: string;
  icon: LucideIcon;
  run: (editor: Editor) => void;
  isActive?: (editor: Editor) => boolean;
  isDisabled?: (editor: Editor) => boolean;
}

const heading = (level: 1 | 2 | 3, icon: LucideIcon): Command => ({
  label: `Heading ${level}`,
  icon,
  run: editor => editor.chain().focus().toggleHeading({level}).run(),
  isActive: editor => editor.isActive('heading', {level}),
});

const align = (textAlign: string, label: string, icon: LucideIcon): Command => ({
  label,
  icon,
  run: editor => editor.chain().focus().setTextAlign(textAlign).run(),
  isActive: editor => editor.isActive({textAlign}),
});

const COMMAND_GROUPS: Command[][] = [
  [
    {
      label: 'Undo',
      icon: Undo,
      run: editor => editor.chain().focus().undo().run(),
      isDisabled: editor => !editor.can().undo(),
    },
    {
      label: 'Redo',
      icon: Redo,
      run: editor => editor.chain().focus().redo().run(),
      isDisabled: editor => !editor.can().redo(),
    },
  ],
  [
    {
      label: 'Bold',
      icon: Bold,
      run: editor => editor.chain().focus().toggleBold().run(),
      isActive: editor => editor.isActive('bold'),
    },
    {
      label: 'Italic',
      icon: Italic,
      run: editor => editor.chain().focus().toggleItalic().run(),
      isActive: editor => editor.isActive('italic'),
    },
    {
      label: 'Strikethrough',
      icon: Strikethrough,
      run: editor => editor.chain().focus().toggleStrike().run(),
      isActive: editor => editor.isActive('strike'),
    },
    {
      label: 'Code',
      icon: Code,
      run: editor => editor.chain().focus().toggleCode().run(),
      isActive: editor => editor.isActive('code'),
    },
  ],
  [heading(1, Heading1), heading(2, Heading2), heading(3, Heading3)],
  [
    {
      label: 'Bullet list',
      icon: List,
      run: editor => editor.chain().focus().toggleBulletList().run(),
      isActive: editor => editor.isActive('bulletList'),
    },
    {
      label: 'Numbered list',
      icon: ListOrdered,
      run: editor => editor.chain().focus().toggleOrderedList().run(),
      isActive: editor => editor.isActive('orderedList'),
    },
    {
      label: 'Quote',
      icon: Quote,
      run: editor => editor.chain().focus().toggleBlockquote().run(),
      isActive: editor => editor.isActive('blockquote'),
    },
  ],
  [
    align('left', 'Align left', AlignLeft),
    align('center', 'Align center', AlignCenter),
    align('right', 'Align right', AlignRight),
    align('justify', 'Justify', AlignJustify),
  ],
];

// Tailwind's palette, dark to light
const COLOR_GROUPS = [
  {name: 'Neutrals', colors: ['#000000', '#374151', '#6B7280', '#9CA3AF', '#D1D5DB', '#F3F4F6', '#FFFFFF']},
  {name: 'Reds', colors: ['#7F1D1D', '#991B1B', '#DC2626', '#EF4444', '#F87171', '#FCA5A5', '#FEE2E2']},
  {name: 'Oranges', colors: ['#7C2D12', '#C2410C', '#EA580C', '#F97316', '#FB923C', '#FDBA74', '#FED7AA']},
  {name: 'Yellows', colors: ['#713F12', '#A16207', '#CA8A04', '#EAB308', '#FACC15', '#FDE047', '#FEF08A']},
  {name: 'Greens', colors: ['#14532D', '#15803D', '#16A34A', '#22C55E', '#4ADE80', '#86EFAC', '#BBF7D0']},
  {name: 'Blues', colors: ['#1E3A8A', '#1D4ED8', '#2563EB', '#3B82F6', '#60A5FA', '#93C5FD', '#DBEAFE']},
  {name: 'Purples', colors: ['#581C87', '#6B21A8', '#7C3AED', '#8B5CF6', '#A78BFA', '#C4B5FD', '#E9D5FF']},
  {name: 'Pinks', colors: ['#831843', '#9F1239', '#DB2777', '#EC4899', '#F472B6', '#F9A8D4', '#FBCFE8']},
];

const HEX_COLOR = /^#[0-9A-F]{6}$/i;

/** The button keeps the editor's selection, so a command acts on what the author selected. */
function ToolbarButton({label, icon: Icon, ...props}: {label: string; icon: LucideIcon} & ComponentProps<'button'>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onMouseDown={e => e.preventDefault()}
      className="h-8 w-8 data-[active=true]:bg-neutral-200"
      {...props}
    >
      <Icon />
    </Button>
  );
}

/** The popovers sit inside the page's own form, which must not submit along with theirs. */
function submitHere(submit: () => void) {
  return (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    submit();
  };
}

function ColorPicker({editor, current}: {editor: Editor; current: string}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');

  const apply = (color: string) => {
    editor.chain().focus().setColor(color).run();
    setCustom('');
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ToolbarButton label="Text color" icon={Palette} />
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-96 w-[302px] overflow-y-auto p-3">
        <form
          onSubmit={submitHere(() => HEX_COLOR.test(custom) && apply(custom))}
          className="mb-3 border-b border-neutral-200 pb-3"
        >
          <label htmlFor="custom-color" className="mb-1 block text-xs font-medium text-neutral-600">
            Custom color
          </label>
          <div className="flex gap-2">
            <Input
              id="custom-color"
              value={custom}
              onChange={e => setCustom(e.target.value.toUpperCase())}
              placeholder="#000000"
              className="h-8 font-mono text-xs"
              maxLength={7}
            />
            <Button type="submit" size="sm" disabled={!HEX_COLOR.test(custom)}>
              Apply
            </Button>
          </div>
        </form>

        <div className="space-y-3">
          {COLOR_GROUPS.map(group => (
            <div key={group.name}>
              <p className="mb-1.5 text-xs font-medium text-neutral-600">{group.name}</p>
              <div className="grid grid-cols-7 gap-1.5">
                {group.colors.map(color => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => apply(color)}
                    className="relative h-8 w-8 rounded border-2 border-neutral-300 transition-[border-color,scale] hover:border-neutral-500 motion-safe:hover:scale-105"
                    style={{backgroundColor: color}}
                    aria-label={color}
                    title={color}
                  >
                    {current.toUpperCase() === color && (
                      <span className="absolute inset-0 m-auto h-2 w-2 rounded-full bg-white shadow-sm" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function LinkEditor({editor, href}: {editor: Editor; href: string | null}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const linked = href !== null;

  const save = () => {
    if (!url) return;
    // The whole link changes, not only the part of it that is selected
    editor.chain().focus().extendMarkRange('link').setLink({href: url}).run();
    setOpen(false);
  };

  const remove = () => {
    editor.chain().focus().unsetLink().run();
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={next => {
        if (next) setUrl(href ?? '');
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <ToolbarButton label="Link" icon={Link} data-active={linked} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-2">
        {/* noValidate: a link may hold a variable, such as {{manageUrl}} */}
        <form noValidate onSubmit={submitHere(save)}>
          <div className="flex gap-2">
            <Input
              type="url"
              aria-label="Link address"
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="h-8 w-64"
            />
            <Button type="submit" size="sm">
              {linked ? 'Update' : 'Add'}
            </Button>
          </div>
          {linked && (
            <div className="mt-2 flex justify-end">
              <Button type="button" size="sm" variant="destructive" onClick={remove}>
                Remove link
              </Button>
            </div>
          )}
        </form>
      </PopoverContent>
    </Popover>
  );
}

interface ToolbarProps {
  editor: Editor;
  onInsertVariable: () => void;
  onInsertImage: () => void;
  canUploadImages: boolean;
}

export function Toolbar({editor, onInsertVariable, onInsertImage, canUploadImages}: ToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({editor}) => ({
      groups: COMMAND_GROUPS.map(group =>
        group.map(({isActive, isDisabled}) => ({
          active: isActive?.(editor) ?? false,
          disabled: isDisabled?.(editor) ?? false,
        })),
      ),
      color: (editor.getAttributes('textStyle').color as string | undefined) ?? '#000000',
      href: editor.isActive('link') ? ((editor.getAttributes('link').href as string | undefined) ?? '') : null,
    }),
  });

  const group = 'flex gap-0.5 border-r border-neutral-200 pr-2';

  return (
    <div className="sticky top-0 z-40 flex flex-wrap gap-1 border-b border-neutral-200 bg-neutral-50 p-2">
      {COMMAND_GROUPS.map((commands, groupIndex) => (
        <div key={commands[0]?.label} className={group}>
          {commands.map(({label, icon, run}, index) => {
            const {active, disabled} = state.groups[groupIndex]![index]!;
            return (
              <ToolbarButton
                key={label}
                label={label}
                icon={icon}
                data-active={active}
                disabled={disabled}
                onClick={() => run(editor)}
              />
            );
          })}
        </div>
      ))}
      <div className={group}>
        <ColorPicker editor={editor} current={state.color} />
      </div>
      <div className={group}>
        <LinkEditor editor={editor} href={state.href} />
      </div>
      <div className={group}>
        <ToolbarButton
          label={canUploadImages ? 'Insert image' : 'Storage not configured'}
          icon={Image}
          onClick={onInsertImage}
          disabled={!canUploadImages}
        />
      </div>
      <ToolbarButton label="Insert variable" icon={Variable} onClick={onInsertVariable} />
    </div>
  );
}
