import {motion} from 'framer-motion';
import React from 'react';
import {Check, Copy} from 'lucide-react';
import {useCopy} from '../lib/useCopy';
import {EASE} from '../lib/motion';

interface CodeBlockProps {
  code: string;
  language?: string;
  title?: string;
}

export function CodeBlock({code, language = 'javascript', title}: CodeBlockProps) {
  const {copied, copy} = useCopy();
  const handleCopy = () => copy(code);

  return (
    <motion.div
      initial={{opacity: 0, y: 20}}
      whileInView={{opacity: 1, y: 0}}
      viewport={{once: true}}
      transition={{duration: 0.7, ease: EASE}}
      className={'group relative overflow-hidden rounded-xl border border-neutral-200 bg-neutral-900 w-full max-w-full dark:bg-tile'}
    >
      <div className={'always-light flex items-center justify-between border-b border-neutral-800 bg-neutral-900 px-6 py-3'}>
        {title && <span className={'text-ui font-medium text-neutral-400'}>{title}</span>}
        {!title && <span className={'text-xs font-medium text-neutral-500'}>{language}</span>}
        <button
          onClick={handleCopy}
          className={
            'flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-300 transition hover:bg-neutral-700 hover:text-white'
          }
          aria-label="Copy code"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3" />
              Copied!
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className={'always-light overflow-x-auto p-6 text-neutral-100 w-full max-w-full'} style={{boxSizing: 'border-box'}}>
        <code className={'font-mono text-ui leading-relaxed'} style={{whiteSpace: 'pre-wrap', wordBreak: 'break-word'}}>
          {code}
        </code>
      </pre>
    </motion.div>
  );
}
