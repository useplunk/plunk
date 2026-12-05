// Declarations TipTap actually round-trips. Anything else is dropped when the visual
// editor loads the HTML, so the element counts as custom HTML.
// - <span>: TextStyle + Color keep `color`. `background-color: initial|transparent`
//   is a TipTap export artifact.
// - <a>: color only. Other declarations on a link are dropped.
// - <p> and <h1>–<h3>: TextAlign (types heading + paragraph) keeps text-align when
//   the value is one of left, center, right, or justify.
const TEXT_ALIGN_VALUES = new Set(['left', 'center', 'right', 'justify']);

const isRoundTrippedStyle = (tag: string, property: string, value: string): boolean => {
  if (tag === 'span') {
    if (property === 'color') return true;
    if (property === 'background-color' && (value === 'initial' || value === 'transparent')) return true;
    return false;
  }
  if (tag === 'a') return property === 'color';
  return property === 'text-align' && TEXT_ALIGN_VALUES.has(value);
};

const hasUnsupportedInlineStyle = (html: string): boolean => {
  const matches = html.matchAll(/<(span|a|p|h[1-3])\b[^>]*?\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi);
  for (const match of matches) {
    // noUncheckedIndexedAccess: the capture is string | undefined even though
    // the group is required when the regex matches.
    const rawTag = match[1];
    if (!rawTag) continue;
    const tag = rawTag.toLowerCase();
    const declarations = (match[2] ?? match[3] ?? '').split(';');
    for (const declaration of declarations) {
      const separator = declaration.indexOf(':');
      if (separator === -1) continue;
      const property = declaration.slice(0, separator).trim().toLowerCase();
      const value = declaration
        .slice(separator + 1)
        .trim()
        .toLowerCase();
      if (!property) continue;
      if (isRoundTrippedStyle(tag, property, value)) continue;
      return true;
    }
  }
  return false;
};

// Detects if HTML contains custom patterns that indicate it was written in the HTML editor
// rather than the visual editor. Custom HTML should render as-is without prose wrapper.
// Shared by the web preview and the API send path so a previewed email matches the sent one.
//
// The TipTap editor in apps/web EmailEditor.tsx loads: StarterKit (paragraphs, headings, lists,
// blockquote, code, hr, bold, italic, strike, etc.), TextAlign, Color, TextStyle, Link,
// ResizableImage, and VariableMention. Of these, TextStyle + Color keep color on a
// span, link color on an anchor is kept as editor output, and TextAlign keeps
// text-align (left, center, right, justify) on paragraphs and headings. We must
// therefore PERMIT what TipTap can represent and REJECT only what it can't.
export const detectCustomHtmlPatterns = (html: string): boolean => {
  if (!html || html.trim() === '') return false;

  const classMatches = html.matchAll(/class\s*=\s*["']([^"']*)["']/gi);
  let hasCustomClasses = false;
  for (const match of classMatches) {
    const classValue = match[1];
    if (!classValue) continue;

    const classes = classValue.split(/\s+/).filter(c => c.length > 0);
    const allowedPrefixes = [
      'prose',
      'variable-',
      'email-image',
      'ProseMirror',
      'resizable-image',
      'selected',
      'resize-handle',
    ];
    const hasDisallowedClass = classes.some(cls => !allowedPrefixes.some(prefix => cls.startsWith(prefix)));
    if (hasDisallowedClass) {
      hasCustomClasses = true;
      break;
    }
  }

  // Custom attributes that carry semantics TipTap doesn't preserve. We require an
  // attribute-boundary (whitespace, `=`, or quote) before the prefix so that query
  // strings like `?id=...` inside an `href="..."` value don't false-match.
  const hasCustomAttributes = /<[a-z][^>]*?[\s"'](?:data-|aria-|role=|id=)/i.test(html);

  // Elements TipTap cannot round-trip with the currently-loaded extension set.
  // - No Table/TableRow/TableCell extensions are loaded -> all table markup is custom.
  // - No Div/Section/etc. block-layout extensions -> reject layout containers.
  // - Form/embed/media/interactive elements have no TipTap representation here.
  // <span>, <a>, <p>, and <h1>–<h3> are intentionally NOT in this list: TipTap emits
  // them, and hasUnsupportedInlineStyle rejects only the style declarations it drops.
  const hasCustomElements =
    /<(?:div|section|article|header|footer|nav|aside|main|table|tr|td|th|tbody|thead|tfoot|colgroup|col|form|input|button|select|textarea|iframe|video|audio|svg|object|embed|details|summary|dialog)\b/i.test(
      html,
    );

  const hasMediaQueries = /@media/i.test(html);
  const hasStyleTags = /<style[^>]*>/i.test(html);

  const hasCustomInlineStyle = hasUnsupportedInlineStyle(html);

  return (
    hasCustomClasses ||
    hasCustomAttributes ||
    hasCustomElements ||
    hasMediaQueries ||
    hasStyleTags ||
    hasCustomInlineStyle
  );
};
