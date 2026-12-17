import {Section, Text} from '@react-email/components';
import * as React from 'react';

interface NoteProps {
  /** Each child renders as its own paragraph. */
  children: React.ReactNode;
}

/**
 * Closing fine print under a hairline: expiry, "if this wasn't you", a fallback link.
 * Replaces coloured callout boxes, which read as bolted on rather than part of the email.
 */
export function Note({children}: NoteProps) {
  return (
    <Section style={{borderTop: '1px solid #e5e7eb'}}>
      {React.Children.toArray(children).map((child, i) => (
        <Text key={i} className="mb-0 mt-6 text-sm leading-relaxed text-gray-500">
          {child}
        </Text>
      ))}
    </Section>
  );
}
