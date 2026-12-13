import {EMAIL_CONTENT_STYLES} from '@plunk/shared';

/** The sent email's own styles, plus those of things that only exist while writing. */
export function EditorStyles() {
  return (
    <>
      <style dangerouslySetInnerHTML={{__html: EMAIL_CONTENT_STYLES}} />
      <style jsx global>{`
        /*
         * Logic tags are structure, not data, so they read as a different kind of thing
         * from the blue value chips above rather than as a second accent colour.
         * Decoration-only: these never appear in the sent email, where the tag has
         * already been rendered away.
         */
        .logic-highlight {
          background-color: #f5f5f5;
          color: #171717;
          padding: 2px 6px;
          border-radius: 3px;
          border: 1px solid #e5e5e5;
          font-family: 'Courier New', monospace;
          font-size: 13px;
        }

        .resizable-image-container.selected {
          outline: 2px solid #3b82f6;
          outline-offset: 2px;
        }

        .ProseMirror:focus {
          outline: none;
        }

        .ProseMirror p.is-editor-empty:first-child::before {
          color: #9ca3af;
          content: attr(data-placeholder);
          float: left;
          height: 0;
          pointer-events: none;
        }

        .tippy-box[data-theme~='variable-suggestion'] {
          background-color: white;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          box-shadow:
            0 4px 6px -1px rgba(0, 0, 0, 0.07),
            0 2px 4px -1px rgba(0, 0, 0, 0.04);
          padding: 4px;
          max-height: 320px;
          overflow-y: auto;
        }

        .tippy-box[data-theme~='variable-suggestion'] .tippy-content {
          padding: 0;
        }

        .suggestion-menu {
          width: 320px;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }

        .suggestion-row {
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding: 7px 10px;
          cursor: pointer;
          border-radius: 4px;
          /* Selection follows the pointer, so this only ever paints one row. */
          transition: background-color 0.12s ease-out;
        }

        /* Matches the focus:bg-neutral-100 used by Select and DropdownMenu: the same
           gesture gets the same highlight. Legible on its own because pointer movement
           moves the selection, so this is the only painted row rather than one of two
           competing ones. */
        .suggestion-row.is-selected {
          background-color: #f5f5f5;
        }

        .suggestion-row-head {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 12px;
        }

        .suggestion-row-label {
          font-size: 13px;
          line-height: 1.3;
          color: #171717;
        }

        .suggestion-row-meta {
          flex-shrink: 0;
          font-size: 11px;
          color: #525252;
          font-variant-numeric: tabular-nums;
        }

        .suggestion-row-syntax {
          font-family: 'Courier New', monospace;
          font-size: 11px;
          line-height: 1.3;
          color: #525252;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .suggestion-empty {
          padding: 12px;
          text-align: center;
          color: #525252;
          font-size: 13px;
        }

        @media (prefers-reduced-motion: reduce) {
          .suggestion-row {
            transition: none;
          }
        }
      `}</style>
    </>
  );
}
