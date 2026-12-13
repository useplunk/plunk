import {mergeAttributes, Node} from '@tiptap/core';
import {NodeViewWrapper, type ReactNodeViewProps, ReactNodeViewRenderer} from '@tiptap/react';
import {useRef} from 'react';

interface ImageAttrs {
  src: string;
  alt?: string;
  title?: string;
  width?: number | string;
  height?: number | string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    image: {
      setImage: (attrs: ImageAttrs) => ReturnType;
    };
  }
}

const HANDLES = [
  {corner: 'se', position: {bottom: '-4px', right: '-4px'}},
  {corner: 'sw', position: {bottom: '-4px', left: '-4px'}},
  {corner: 'ne', position: {top: '-4px', right: '-4px'}},
  {corner: 'nw', position: {top: '-4px', left: '-4px'}},
] as const;

const MIN_SIZE = 50;

function ResizableImageComponent({node, updateAttributes, selected}: ReactNodeViewProps) {
  const imageRef = useRef<HTMLImageElement>(null);

  // Dragging sideways sets the width, and the height follows to keep the proportions.
  const startResize = (start: React.MouseEvent, corner: (typeof HANDLES)[number]['corner']) => {
    start.preventDefault();
    start.stopPropagation();
    if (!imageRef.current) return;

    const {width: startWidth, height: startHeight} = imageRef.current.getBoundingClientRect();
    const direction = corner.endsWith('e') ? 1 : -1;

    const resize = (event: MouseEvent) => {
      const width = Math.max(MIN_SIZE, startWidth + direction * (event.clientX - start.clientX));
      const height = Math.max(MIN_SIZE, (width * startHeight) / startWidth);
      updateAttributes({width: Math.round(width), height: Math.round(height)});
    };
    const stop = () => {
      document.removeEventListener('mousemove', resize);
      document.removeEventListener('mouseup', stop);
    };
    document.addEventListener('mousemove', resize);
    document.addEventListener('mouseup', stop);
  };

  const {src, alt, title, width, height} = node.attrs as ImageAttrs;

  return (
    <NodeViewWrapper className="resizable-image-wrapper">
      <div
        className={`resizable-image-container ${selected ? 'selected' : ''}`}
        style={{display: 'inline-block', position: 'relative', maxWidth: '100%'}}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imageRef}
          src={src}
          alt={alt || ''}
          title={title || ''}
          width={width}
          height={height}
          className="email-image"
          style={{
            display: 'block',
            maxWidth: '100%',
            height: 'auto',
            width: width ? `${width}px` : 'auto',
          }}
        />
        {selected &&
          HANDLES.map(({corner, position}) => (
            <div
              key={corner}
              className={`resize-handle resize-handle-${corner}`}
              onMouseDown={e => startResize(e, corner)}
              style={{
                position: 'absolute',
                ...position,
                width: '12px',
                height: '12px',
                backgroundColor: '#3b82f6',
                border: '2px solid white',
                borderRadius: '50%',
                cursor: `${corner}-resize`,
                zIndex: 10,
              }}
            />
          ))}
      </div>
    </NodeViewWrapper>
  );
}

export const ResizableImage = Node.create({
  name: 'image',
  group: 'block',
  draggable: true,
  inline: false,

  addAttributes() {
    return {
      src: {
        default: null,
      },
      alt: {
        default: null,
      },
      title: {
        default: null,
      },
      width: {
        default: null,
        parseHTML: element => {
          const width = element.getAttribute('width');
          return width ? parseInt(width, 10) : null;
        },
        renderHTML: attributes => {
          if (!attributes.width) {
            return {};
          }
          return {
            width: attributes.width,
          };
        },
      },
      height: {
        default: null,
        parseHTML: element => {
          const height = element.getAttribute('height');
          return height ? parseInt(height, 10) : null;
        },
        renderHTML: attributes => {
          if (!attributes.height) {
            return {};
          }
          return {
            height: attributes.height,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'img[src]',
      },
    ];
  },

  renderHTML({HTMLAttributes}) {
    return ['img', mergeAttributes(HTMLAttributes, {class: 'email-image'})];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageComponent);
  },

  addCommands() {
    return {
      setImage:
        attrs =>
        ({commands}) => {
          return commands.insertContent({
            type: this.name,
            attrs,
          });
        },
    };
  },
});
