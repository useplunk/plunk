import {wrapEmailWithStyles} from '@plunk/shared';
import {cn} from '@plunk/ui';
import {useEffect, useRef, useState} from 'react';

/**
 * The email itself, in a sandboxed frame that grows to fit its content, so it never
 * scrolls inside the page that shows it. Scripts never run; links open in
 * a new tab rather than trying to load inside the preview.
 */
export function EmailFrame({html}: {html: string}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(320);
  const [loaded, setLoaded] = useState(false);

  const srcDoc = withNewTabLinks(wrapEmailWithStyles(html));

  useEffect(() => {
    const iframe = frame.current;
    if (!iframe) return;

    let observer: ResizeObserver | undefined;

    // The frame is same-origin (no scripts), so the page can measure it. Watching for
    // resizes catches images that load after the frame does and reflow at a new width.
    const attach = () => {
      const doc = iframe.contentDocument;
      if (!doc?.documentElement) return;
      // The rendered height of the document, not scrollHeight: scrollHeight never reports
      // less than the frame itself, so the frame could grow but never shrink back when the
      // email reflows shorter at a wider or narrower width.
      const measure = () => setHeight(Math.ceil(doc.documentElement.getBoundingClientRect().height));
      measure();
      setLoaded(true);
      observer?.disconnect();
      observer = new ResizeObserver(measure);
      observer.observe(doc.documentElement);
      if (doc.body) observer.observe(doc.body);
    };

    iframe.addEventListener('load', attach);
    if (iframe.contentDocument?.readyState === 'complete') attach();

    return () => {
      iframe.removeEventListener('load', attach);
      observer?.disconnect();
    };
  }, [srcDoc]);

  return (
    <iframe
      ref={frame}
      title="Email content"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={srcDoc}
      className={cn('block w-full border-0 transition-opacity duration-150', loaded ? 'opacity-100' : 'opacity-0')}
      style={{height}}
    />
  );
}

function withNewTabLinks(document: string): string {
  const base = '<base target="_blank">';
  return /<head[^>]*>/i.test(document)
    ? document.replace(/<head[^>]*>/i, match => `${match}${base}`)
    : `${base}${document}`;
}
