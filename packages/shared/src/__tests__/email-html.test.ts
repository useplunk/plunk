import {describe, expect, it} from 'vitest';

import {detectCustomHtmlPatterns, detectEditorCustomHtmlPatterns, wrapEmailWithStyles} from '../email-html.js';

describe('detectCustomHtmlPatterns', () => {
  describe('empty / whitespace input', () => {
    it('returns false for empty string', () => {
      expect(detectCustomHtmlPatterns('')).toBe(false);
    });

    it('returns false for whitespace-only string', () => {
      expect(detectCustomHtmlPatterns('   \n\t  ')).toBe(false);
    });
  });

  describe('content TipTap can round-trip (should NOT be flagged as custom)', () => {
    it('returns false for a basic paragraph', () => {
      expect(detectCustomHtmlPatterns('<p>Hello</p>')).toBe(false);
    });

    it('returns false for headings, lists, blockquote, bold, italic', () => {
      expect(
        detectCustomHtmlPatterns(
          '<h1>Title</h1><p><strong>bold</strong> <em>italic</em></p><ul><li>one</li></ul><blockquote>quote</blockquote>',
        ),
      ).toBe(false);
    });

    it('returns false for <span> with inline color style (TipTap TextStyle output)', () => {
      expect(detectCustomHtmlPatterns('<span style="color: rgb(220, 38, 38)">red</span>')).toBe(false);
    });

    it('returns false for <span> with background-color: initial (TipTap export artifact)', () => {
      expect(detectCustomHtmlPatterns('<span style="background-color: initial">stuff</span>')).toBe(false);
    });

    it('returns false for <span> with background-color: transparent (TipTap export artifact)', () => {
      expect(detectCustomHtmlPatterns('<span style="background-color: transparent">stuff</span>')).toBe(false);
    });

    it('returns false for <a> with inline style (TipTap Link output)', () => {
      expect(detectCustomHtmlPatterns('<a href="https://example.com" style="color: red">link</a>')).toBe(false);
    });

    it('returns false for paragraph with inline text-align style', () => {
      expect(detectCustomHtmlPatterns('<p style="text-align: center">centered</p>')).toBe(false);
    });

    it('returns false when an href URL contains "id=" or "contactId=" (must not match custom-attr regex)', () => {
      expect(
        detectCustomHtmlPatterns('<a href="https://example.com/u?contactId=abc&id=123">unsub</a>'),
      ).toBe(false);
    });

    it('returns false for allowed class prefixes', () => {
      expect(detectCustomHtmlPatterns('<p class="prose">x</p>')).toBe(false);
      expect(detectCustomHtmlPatterns('<span class="variable-mention">x</span>')).toBe(false);
      expect(detectCustomHtmlPatterns('<img class="email-image" src="x" />')).toBe(false);
    });
    it('returns false for a TipTap-style colored span wrapped in a paragraph', () => {
      expect(
        detectCustomHtmlPatterns('<p>Hello <span style="color: rgb(220, 38, 38);">world</span>!</p>'),
      ).toBe(false);
    });

    it('keeps returning false for <p> with margin so sending still wraps it in the prose layout', () => {
      expect(detectCustomHtmlPatterns('<p style="margin:0 0 12px">Hi {{name}}</p><p>...</p>')).toBe(false);
    });
  });

  describe('content TipTap can NOT round-trip (should be flagged as custom)', () => {
    it('returns true for <span> with a real background-color (TextStyle drops it)', () => {
      expect(detectCustomHtmlPatterns('<span style="background-color: #ff0">hi</span>')).toBe(true);
    });

    it('returns true for <span> with font-size alongside color', () => {
      expect(detectCustomHtmlPatterns('<p><span style="color: red; font-size: 20px">hi</span></p>')).toBe(true);
    });

    it('returns true for <div>', () => {
      expect(detectCustomHtmlPatterns('<div>stuff</div>')).toBe(true);
    });

    it('returns true for <table> markup (no TipTap Table extension loaded)', () => {
      expect(detectCustomHtmlPatterns('<table><tr><td>x</td></tr></table>')).toBe(true);
    });

    it('returns true for <style> tag', () => {
      expect(detectCustomHtmlPatterns('<style>p { color: red; }</style>')).toBe(true);
    });

    it('returns true for @media query inside a style block', () => {
      expect(detectCustomHtmlPatterns('@media (max-width: 600px) { ... }')).toBe(true);
    });

    it('returns true for custom data-* attribute', () => {
      expect(detectCustomHtmlPatterns('<p data-foo="bar">x</p>')).toBe(true);
    });

    it('returns true for aria-* attribute', () => {
      expect(detectCustomHtmlPatterns('<p aria-label="x">y</p>')).toBe(true);
    });

    it('returns true for role= attribute', () => {
      expect(detectCustomHtmlPatterns('<p role="presentation">x</p>')).toBe(true);
    });

    it('returns true for id= attribute on an element', () => {
      expect(detectCustomHtmlPatterns('<p id="main">x</p>')).toBe(true);
    });

    it('returns true for a disallowed CSS class', () => {
      expect(detectCustomHtmlPatterns('<p class="custom">x</p>')).toBe(true);
    });

    it('returns true for <section>, <article>, <header>, <footer>, <nav>, <aside>, <main>', () => {
      expect(detectCustomHtmlPatterns('<section>x</section>')).toBe(true);
      expect(detectCustomHtmlPatterns('<article>x</article>')).toBe(true);
      expect(detectCustomHtmlPatterns('<header>x</header>')).toBe(true);
      expect(detectCustomHtmlPatterns('<footer>x</footer>')).toBe(true);
      expect(detectCustomHtmlPatterns('<nav>x</nav>')).toBe(true);
      expect(detectCustomHtmlPatterns('<aside>x</aside>')).toBe(true);
      expect(detectCustomHtmlPatterns('<main>x</main>')).toBe(true);
    });

    it('returns true for form/input/button/iframe/svg', () => {
      expect(detectCustomHtmlPatterns('<form>x</form>')).toBe(true);
      expect(detectCustomHtmlPatterns('<input type="text" />')).toBe(true);
      expect(detectCustomHtmlPatterns('<button>x</button>')).toBe(true);
      expect(detectCustomHtmlPatterns('<iframe src="x"></iframe>')).toBe(true);
      expect(detectCustomHtmlPatterns('<svg><circle /></svg>')).toBe(true);
    });
  });
});

describe('detectEditorCustomHtmlPatterns', () => {
  it('returns false for styles TipTap round-trips on paragraphs, headings, and spans', () => {
    expect(detectEditorCustomHtmlPatterns('<p style="text-align: center">centered</p>')).toBe(false);
    expect(detectEditorCustomHtmlPatterns('<p style=text-align:center>centered</p>')).toBe(false);
    expect(detectEditorCustomHtmlPatterns('<h1 style="text-align: right">Title</h1>')).toBe(false);
    expect(detectEditorCustomHtmlPatterns('<h2 style="text-align: justify">Title</h2>')).toBe(false);
    expect(detectEditorCustomHtmlPatterns('<span style="color: rgb(220, 38, 38)">red</span>')).toBe(false);
    expect(detectEditorCustomHtmlPatterns('<span style="background-color: initial">stuff</span>')).toBe(false);
  });

  it('returns true for <p> with font-size, margin, or unquoted unsupported style', () => {
    expect(detectEditorCustomHtmlPatterns('<p style="font-size: 16px">hi</p>')).toBe(true);
    expect(detectEditorCustomHtmlPatterns('<p style="margin: 0 0 16px">hi</p>')).toBe(true);
    expect(detectEditorCustomHtmlPatterns('<p style=font-size:20px>hi</p>')).toBe(true);
    expect(detectEditorCustomHtmlPatterns('<p style="text-align: center; font-size: 16px">hi</p>')).toBe(true);
    expect(detectEditorCustomHtmlPatterns('<p style="text-align: left; margin: 0">hi</p>')).toBe(true);
    expect(detectEditorCustomHtmlPatterns('<p style="text-align: start">hi</p>')).toBe(true);
  });

  it('returns true for <a> with inline style including color (TipTap Link does not parse style)', () => {
    expect(detectEditorCustomHtmlPatterns('<a href="https://example.com" style="color: red">link</a>')).toBe(true);
    expect(detectEditorCustomHtmlPatterns('<a href="https://example.com" style="font-size: 16px">link</a>')).toBe(true);
    expect(detectEditorCustomHtmlPatterns('<a href="https://example.com" style="margin: 0">link</a>')).toBe(true);
    expect(
      detectEditorCustomHtmlPatterns('<a href="https://example.com" style="color: red; font-size: 16px">link</a>'),
    ).toBe(true);
  });

  it.each([
    '<ul style="margin: 0"><li>x</li></ul>',
    '<ol><li style="margin: 0">x</li></ol>',
    '<blockquote style="margin: 0"><p>x</p></blockquote>',
    '<p><strong style="color: red">x</strong></p>',
    '<p><em style="font-size: 20px">x</em></p>',
    '<img src="https://example.com/a.png" style="width: 50px">',
    '<hr style="margin: 0">',
    '<h4 style="text-align: center">x</h4>',
  ])('returns true for a style on any other element, without changing how it is sent: %s', html => {
    expect(detectEditorCustomHtmlPatterns(html)).toBe(true);
    expect(detectCustomHtmlPatterns(html)).toBe(false);
  });

  it('leaves an unquoted span style to the editor check only', () => {
    expect(detectEditorCustomHtmlPatterns('<span style=font-size:20px>x</span>')).toBe(true);
    expect(detectCustomHtmlPatterns('<span style=font-size:20px>x</span>')).toBe(false);
  });

  it('returns false for empty content and unstyled markup', () => {
    expect(detectEditorCustomHtmlPatterns('')).toBe(false);
    expect(detectEditorCustomHtmlPatterns('<h1>Hi</h1><ul><li><a href="https://example.com">x</a></li></ul>')).toBe(false);
  });

  it('returns true for a heading with font-size', () => {
    expect(detectEditorCustomHtmlPatterns('<h2 style="font-size: 20px">Title</h2>')).toBe(true);
  });
});

describe('wrapEmailWithStyles', () => {
  it('puts content from the visual editor in a styled document', () => {
    const document = wrapEmailWithStyles('<p>Hello $& {{name}}</p>');

    expect(document).toMatch(/^<!DOCTYPE html>/);
    expect(document).toContain('<p>Hello $& {{name}}</p>');
    // The footer is inserted before this
    expect(document).toContain('</body>');
  });

  it('leaves custom HTML as it was written', () => {
    const html = '<html><body><table><tr><td>Hi</td></tr></table></body></html>';

    expect(wrapEmailWithStyles(html)).toBe(html);
  });
});
